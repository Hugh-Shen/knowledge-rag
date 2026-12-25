import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma.service.js';

/**
 * Database Repository 对外暴露的稳定类型。
 *
 * 不直接暴露 Prisma Generator 生成的 Enum 类型。
 */
export type DocumentStatusValue = 'ACTIVE' | 'ARCHIVED';

export type DocumentProcessingStatus =
  | 'UPLOADED'
  | 'PROCESSING'
  | 'INDEXED'
  | 'FAILED';

export type DocumentPublicationStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'SUPERSEDED'
  | 'WITHDRAWN';

export type IndexingJobTypeValue = 'INDEX' | 'REINDEX';

export type IndexingJobStatusValue =
  | 'QUEUED'
  | 'PROCESSING'
  | 'RETRYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

/**
 * 文档列表查询结果。
 */
export interface DocumentListItem {
  id: string;
  name: string;
  status: DocumentStatusValue;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;

  versions: Array<{
    id: string;
    versionNumber: number;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    processingStatus: DocumentProcessingStatus;
    publicationStatus: DocumentPublicationStatus;
    createdAt: Date;

    indexingJobs: Array<{
      id: string;
      type: IndexingJobTypeValue;
      status: IndexingJobStatusValue;
      lastErrorCode: string | null;
      createdAt: Date;
    }>;
  }>;
}

export interface CreateDocumentUploadInput {
  documentId: string;
  documentVersionId: string;
  indexingJobId: string;

  tenantId: string;
  knowledgeBaseId: string;

  name: string;

  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  fileSha256: string;
  storageKey: string;

  idempotencyKey: string;
}

export interface CreateDocumentVersionUploadInput {
  documentId: string;
  documentVersionId: string;
  indexingJobId: string;

  tenantId: string;
  knowledgeBaseId: string;

  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  fileSha256: string;
  storageKey: string;

  idempotencyKey: string;
}

@Injectable()
export class DocumentRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 创建一份新的逻辑文档，以及它的第一个版本和索引任务。
   *
   * 三条业务记录必须在同一个数据库事务内创建。
   */
  createInitialUpload(input: CreateDocumentUploadInput) {
    return this.prisma.$transaction(async (tx) => {
      const document = await tx.document.create({
        data: {
          id: input.documentId,
          tenantId: input.tenantId,
          knowledgeBaseId: input.knowledgeBaseId,
          name: input.name,
        },

        select: {
          id: true,
          tenantId: true,
          knowledgeBaseId: true,
          name: true,
          status: true,
          createdAt: true,
        },
      });

      const documentVersion = await tx.documentVersion.create({
        data: {
          id: input.documentVersionId,
          documentId: document.id,

          versionNumber: 1,

          originalFilename: input.originalFilename,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          fileSha256: input.fileSha256,
          storageKey: input.storageKey,
        },

        select: {
          id: true,
          documentId: true,
          versionNumber: true,
          originalFilename: true,
          mimeType: true,
          sizeBytes: true,
          fileSha256: true,
          storageKey: true,
          processingStatus: true,
          publicationStatus: true,
          createdAt: true,
        },
      });

      const indexingJob = await tx.indexingJob.create({
        data: {
          id: input.indexingJobId,

          documentId: document.id,
          documentVersionId: documentVersion.id,

          type: 'INDEX',
          status: 'QUEUED',

          idempotencyKey: input.idempotencyKey,
        },

        select: {
          id: true,
          documentId: true,
          documentVersionId: true,
          type: true,
          status: true,
          idempotencyKey: true,
          createdAt: true,
        },
      });

      return {
        document,
        documentVersion,
        indexingJob,
      };
    });
  }

  /**
   * 给已有逻辑文档创建一个新版本。
   *
   * 版本号由数据库中已有的最大版本号递增得到，
   * 不能由前端决定。
   */
  createVersionUpload(
    input: CreateDocumentVersionUploadInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const document = await tx.document.findFirst({
        where: {
          id: input.documentId,
          tenantId: input.tenantId,
          knowledgeBaseId: input.knowledgeBaseId,
          status: 'ACTIVE',
          deletedAt: null,
        },

        select: {
          id: true,
        },
      });

      if (!document) {
        return null;
      }

      const latestVersion = await tx.documentVersion.aggregate({
        where: {
          documentId: document.id,
        },

        _max: {
          versionNumber: true,
        },
      });

      const versionNumber =
        (latestVersion._max.versionNumber ?? 0) + 1;

      const documentVersion = await tx.documentVersion.create({
        data: {
          id: input.documentVersionId,
          documentId: document.id,

          versionNumber,

          originalFilename: input.originalFilename,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          fileSha256: input.fileSha256,
          storageKey: input.storageKey,
        },

        select: {
          id: true,
          documentId: true,
          versionNumber: true,
          originalFilename: true,
          mimeType: true,
          sizeBytes: true,
          fileSha256: true,
          storageKey: true,
          processingStatus: true,
          publicationStatus: true,
          createdAt: true,
        },
      });

      const indexingJob = await tx.indexingJob.create({
        data: {
          id: input.indexingJobId,

          documentId: document.id,
          documentVersionId: documentVersion.id,

          type: 'INDEX',
          status: 'QUEUED',

          idempotencyKey: input.idempotencyKey,
        },

        select: {
          id: true,
          documentId: true,
          documentVersionId: true,
          type: true,
          status: true,
          idempotencyKey: true,
          createdAt: true,
        },
      });

      return {
        documentVersion,
        indexingJob,
      };
    });
  }

  /**
   * 根据幂等键查询已经提交过的上传任务。
   *
   * IndexingJob.idempotencyKey 在数据库中有唯一约束。
   */
  findUploadByIdempotencyKey(idempotencyKey: string) {
    return this.prisma.indexingJob.findUnique({
      where: {
        idempotencyKey,
      },

      select: {
        id: true,
        documentId: true,
        documentVersionId: true,
        type: true,
        status: true,
        bullmqJobId: true,

        documentVersion: {
          select: {
            id: true,
            versionNumber: true,
            originalFilename: true,
            mimeType: true,
            sizeBytes: true,
            fileSha256: true,
            processingStatus: true,
            publicationStatus: true,

            document: {
              select: {
                id: true,
                tenantId: true,
                knowledgeBaseId: true,
                name: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * 将 BullMQ Job ID 回写到业务任务记录。
   *
   * BullMQ Job ID 只作为追踪标识，
   * 不作为业务任务状态的唯一来源。
   */
  setBullMqJobId(
    indexingJobId: string,
    bullmqJobId: string,
  ) {
    return this.prisma.indexingJob.update({
      where: {
        id: indexingJobId,
      },

      data: {
        bullmqJobId,
      },
    });
  }

  /**
   * Redis / BullMQ 入队失败时，记录业务任务失败。
   *
   * 原始文件和 DocumentVersion 仍然保留，
   * 后续可以通过重新索引接口恢复处理。
   */
  markQueueEnqueueFailed(
    indexingJobId: string,
    errorMessage: string,
  ) {
    return this.prisma.indexingJob.update({
      where: {
        id: indexingJobId,
      },

      data: {
        status: 'FAILED',
        lastErrorCode: 'QUEUE_ENQUEUE_FAILED',
        lastErrorMessage: errorMessage.slice(0, 1000),
        failedAt: new Date(),
      },
    });
  }

  /**
   * 查询一个知识库下的文档列表。
   *
   * 每份文档只返回最新版本的摘要信息。
   */
  listDocuments(input: {
    tenantId: string;
    knowledgeBaseId: string;
    limit: number;
  }) {
    return this.prisma.document.findMany({
      where: {
        tenantId: input.tenantId,
        knowledgeBaseId: input.knowledgeBaseId,
        deletedAt: null,
      },

      orderBy: [
        { updatedAt: 'desc' },
        { id: 'desc' },
      ],

      take: input.limit,

      select: {
        id: true,
        name: true,
        status: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,

        versions: {
          orderBy: {
            versionNumber: 'desc',
          },

          take: 1,

          select: {
            id: true,
            versionNumber: true,
            originalFilename: true,
            mimeType: true,
            sizeBytes: true,
            processingStatus: true,
            publicationStatus: true,
            createdAt: true,

            indexingJobs: {
              orderBy: {
                createdAt: 'desc',
              },

              take: 1,

              select: {
                id: true,
                type: true,
                status: true,
                lastErrorCode: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * 查询文档详情及其所有版本。
   */
  findDocument(input: {
    tenantId: string;
    knowledgeBaseId: string;
    documentId: string;
  }) {
    return this.prisma.document.findFirst({
      where: {
        id: input.documentId,
        tenantId: input.tenantId,
        knowledgeBaseId: input.knowledgeBaseId,
        deletedAt: null,
      },

      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,

        versions: {
          orderBy: {
            versionNumber: 'desc',
          },

          select: {
            id: true,
            versionNumber: true,
            versionLabel: true,
            originalFilename: true,
            mimeType: true,
            sizeBytes: true,
            fileSha256: true,
            processingStatus: true,
            publicationStatus: true,
            publishedAt: true,
            effectiveFrom: true,
            effectiveTo: true,
            createdAt: true,

            indexingJobs: {
              orderBy: {
                createdAt: 'desc',
              },

              select: {
                id: true,
                type: true,
                status: true,
                attemptCount: true,
                lastErrorCode: true,
                lastErrorMessage: true,
                startedAt: true,
                completedAt: true,
                failedAt: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * 修改文档名称。
   */
  async renameDocument(input: {
    tenantId: string;
    knowledgeBaseId: string;
    documentId: string;
    name: string;
  }) {
    const result = await this.prisma.document.updateMany({
      where: {
        id: input.documentId,
        tenantId: input.tenantId,
        knowledgeBaseId: input.knowledgeBaseId,
        deletedAt: null,
      },

      data: {
        name: input.name,
      },
    });

    return result.count;
  }

  /**
   * 软删除文档。
   *
   * 不立即删除原始文件、版本、Chunk 或历史索引任务。
   */
  softDeleteDocument(input: {
    tenantId: string;
    knowledgeBaseId: string;
    documentId: string;
  }) {
    return this.prisma.document.updateMany({
      where: {
        id: input.documentId,
        tenantId: input.tenantId,
        knowledgeBaseId: input.knowledgeBaseId,
        deletedAt: null,
      },

      data: {
        deletedAt: new Date(),
      },
    });
  }

  /**
   * 创建一个已有文档版本的重新索引任务。
   */
  createReindexJob(input: {
    documentId: string;
    documentVersionId: string;
    indexingJobId: string;
    tenantId: string;
    knowledgeBaseId: string;
    idempotencyKey: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const version = await tx.documentVersion.findFirst({
        where: {
          id: input.documentVersionId,
          documentId: input.documentId,

          document: {
            is: {
              tenantId: input.tenantId,
              knowledgeBaseId: input.knowledgeBaseId,
              status: 'ACTIVE',
              deletedAt: null,
            },
          },
        },

        select: {
          id: true,
          documentId: true,
          versionNumber: true,
          storageKey: true,
          originalFilename: true,
          mimeType: true,
          sizeBytes: true,
          processingStatus: true,
          publicationStatus: true,
        },
      });

      if (!version) {
        return null;
      }

      const indexingJob = await tx.indexingJob.create({
        data: {
          id: input.indexingJobId,

          documentId: version.documentId,
          documentVersionId: version.id,

          type: 'REINDEX',
          status: 'QUEUED',

          idempotencyKey: input.idempotencyKey,
        },

        select: {
          id: true,
          documentId: true,
          documentVersionId: true,
          type: true,
          status: true,
          createdAt: true,
        },
      });

      return {
        version,
        indexingJob,
      };
    });
  }
}