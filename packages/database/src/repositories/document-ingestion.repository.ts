import { Injectable } from '@nestjs/common';

import {
  Prisma,
} from '../generated/prisma/client.js';

import {
  PrismaService,
} from '../prisma.service.js';

export interface IngestionJobPayload {
  indexingJobId: string;
  documentId: string;
  documentVersionId: string;
}

export interface PersistIngestionInput {
  indexingJobId: string;
  documentId: string;
  documentVersionId: string;

  canonicalText: string;
  canonicalTextSha256: string;

  parserMetadata: Record<string, unknown>;

  chunks: Array<{
    id: string;
    chunkIndex: number;
    content: string;
    contentSha256: string;
    tokenCount: number;
    startIndex: number;
    endIndex: number;
    sectionPath?: readonly string[];
    structureConfidence?: number;
    pageNumber?: number;
  }>;
}

@Injectable()
export class DocumentIngestionRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 开始处理索引任务。
   *
   * 同时验证：
   * 1. IndexingJob 是否存在。
   * 2. Job 与 Document / DocumentVersion 是否匹配。
   * 3. Document 是否仍然有效。
   * 4. Job 是否已经完成或取消。
   *
   * Worker 不信任 Redis 中的 Payload，
   * 必须重新以 PostgreSQL 中的业务关系为准。
   */
  async startIngestion(
    input: IngestionJobPayload,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const job = await tx.indexingJob.findFirst({
        where: {
          id: input.indexingJobId,
          documentId: input.documentId,
          documentVersionId: input.documentVersionId,
        },

        select: {
          id: true,
          status: true,

          documentVersion: {
            select: {
              id: true,
              documentId: true,
              versionNumber: true,
              versionLabel: true,
              originalFilename: true,
              mimeType: true,
              storageKey: true,
              publishedAt: true,
              effectiveFrom: true,
              effectiveTo: true,
              publicationStatus: true,

              document: {
                select: {
                  id: true,
                  status: true,
                  deletedAt: true,
                },
              },
            },
          },
        },
      });

      if (!job) {
        return {
          state: 'INVALID' as const,
        };
      }

      if (
        job.status === 'COMPLETED' ||
        job.status === 'CANCELLED'
      ) {
        return {
          state: 'SKIP' as const,
        };
      }

      const document = job.documentVersion.document;

      if (
        document.status !== 'ACTIVE' ||
        document.deletedAt !== null
      ) {
        await tx.indexingJob.update({
          where: {
            id: job.id,
          },

          data: {
            status: 'CANCELLED',
            cancelledAt: new Date(),
          },
        });

        return {
          state: 'SKIP' as const,
        };
      }

      const now = new Date();

      await tx.indexingJob.update({
        where: {
          id: job.id,
        },

        data: {
          status: 'PROCESSING',
          attemptCount: {
            increment: 1,
          },
          startedAt: now,
          lastAttemptAt: now,
          failedAt: null,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
      });

      await tx.documentVersion.update({
        where: {
          id: input.documentVersionId,
        },

        data: {
          processingStatus: 'PROCESSING',
        },
      });

      return {
        state: 'PROCESS' as const,

        indexingJobId: job.id,

        documentId: job.documentVersion.documentId,

        documentVersionId: job.documentVersion.id,

        versionNumber: job.documentVersion.versionNumber,

        versionLabel: job.documentVersion.versionLabel,

        originalFilename:
          job.documentVersion.originalFilename,

        mimeType: job.documentVersion.mimeType,

        storageKey: job.documentVersion.storageKey,

        publishedAt: job.documentVersion.publishedAt,

        effectiveFrom: job.documentVersion.effectiveFrom,

        effectiveTo: job.documentVersion.effectiveTo,

        publicationStatus:
          job.documentVersion.publicationStatus,
      };
    });
  }

  /**
   * 持久化解析结果和 Chunk。
   *
   * Canonical Text、Chunk、DocumentVersion 状态、
   * IndexingJob 状态必须在一个事务内完成。
   */
  async completeIngestion(
    input: PersistIngestionInput,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const document = await tx.document.findFirst({
        where: {
          id: input.documentId,
          status: 'ACTIVE',
          deletedAt: null,
        },

        select: {
          id: true,
        },
      });

      if (!document) {
        throw new Error(
          'Document is no longer active; ingestion was rejected',
        );
      }

      const job = await tx.indexingJob.findFirst({
        where: {
          id: input.indexingJobId,
          documentId: input.documentId,
          documentVersionId: input.documentVersionId,
          status: 'PROCESSING',
        },

        select: {
          id: true,
        },
      });

      if (!job) {
        throw new Error(
          'IndexingJob is no longer in PROCESSING state',
        );
      }

      await tx.chunk.deleteMany({
        where: {
          documentId: input.documentId,
          documentVersionId: input.documentVersionId,
        },
      });

      if (input.chunks.length > 0) {
        await tx.chunk.createMany({
          data: input.chunks.map((chunk) => ({
            id: chunk.id,
            documentId: input.documentId,
            documentVersionId: input.documentVersionId,

            chunkIndex: chunk.chunkIndex,

            content: chunk.content,
            contentSha256: chunk.contentSha256,
            tokenCount: chunk.tokenCount,

            startIndex: chunk.startIndex,
            endIndex: chunk.endIndex,

            sectionPath: chunk.sectionPath
              ? [...chunk.sectionPath]
              : undefined,

            structureConfidence:
              chunk.structureConfidence,

            pageNumber: chunk.pageNumber,
          })),
        });
      }

      await tx.documentVersion.update({
        where: {
          id: input.documentVersionId,
        },

        data: {
          canonicalText: input.canonicalText,

          canonicalTextSha256:
            input.canonicalTextSha256,

          parserMetadata:
            input.parserMetadata as Prisma.InputJsonValue,

          processingStatus: 'INDEXED',
        },
      });

      await tx.indexingJob.update({
        where: {
          id: input.indexingJobId,
        },

        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          failedAt: null,
          lastErrorCode: null,
          lastErrorMessage: null,
        },
      });
    });
  }

  /**
   * 记录一次处理失败。
   *
   * 尚有 BullMQ 重试机会时，业务状态为 RETRYING。
   * 最终失败时，才将 DocumentVersion 标记为 FAILED。
   */
  async failIngestion(input: {
    indexingJobId: string;
    documentVersionId: string;
    errorCode: string;
    errorMessage: string;
    willRetry: boolean;
  }): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.indexingJob.updateMany({
        where: {
          id: input.indexingJobId,
          status: 'PROCESSING',
        },

        data: {
          status: input.willRetry
            ? 'RETRYING'
            : 'FAILED',

          lastErrorCode: input.errorCode.slice(0, 100),

          lastErrorMessage:
            input.errorMessage.slice(0, 2000),

          failedAt: input.willRetry
            ? null
            : new Date(),
        },
      });

      if (!input.willRetry) {
        await tx.documentVersion.updateMany({
          where: {
            id: input.documentVersionId,
          },

          data: {
            processingStatus: 'FAILED',
          },
        });
      }
    });
  }
}