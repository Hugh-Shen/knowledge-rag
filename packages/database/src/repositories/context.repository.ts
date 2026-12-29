import { Injectable } from '@nestjs/common';

import {
  Prisma,
} from '../generated/prisma/client.js';

import {
  PrismaService,
} from '../prisma.service.js';

export interface ContextChunkAnchor {
  documentId: string;
  documentVersionId: string;
  chunkIndex: number;
}

export interface AdjacentChunkRecord {
  chunkId: string;
  chunkIndex: number;

  content: string;
  contentSha256: string;
  tokenCount: number;

  startIndex: number;
  endIndex: number;

  sectionPath: unknown;
  structureConfidence: number | null;
  pageNumber: number | null;

  tenantId: string;
  knowledgeBaseId: string;
  documentId: string;
  documentName: string;

  documentVersionId: string;
  versionNumber: number;
  versionLabel: string | null;

  publicationStatus:
    | 'DRAFT'
    | 'PUBLISHED'
    | 'SUPERSEDED'
    | 'WITHDRAWN';

  publishedAt: Date | null;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
}

@Injectable()
export class ContextRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 查询核心 Chunk 前后各一个相邻 Chunk。
   *
   * 权限约束：
   * 1. 必须属于当前 tenantId。
   * 2. 必须属于 Scope Resolver 返回的 KnowledgeBase IDs。
   * 3. Document 必须 ACTIVE 且未软删除。
   * 4. KnowledgeBase 必须 ACTIVE。
   * 5. DocumentVersion 必须已经完成索引。
   *
   * 坐标约束：
   * - 必须是同一个 Document。
   * - 必须是同一个 DocumentVersion。
   * - 仅根据 chunkIndex 查找前后相邻项。
   *
   * 最后是否真正合并，由 rag-core 的文本区间算法决定。
   */
  async findAdjacentChunks(input: {
    tenantId: string;

    knowledgeBaseIds: readonly string[];

    anchors: readonly ContextChunkAnchor[];

  }): Promise<AdjacentChunkRecord[]> {
    if (
      input.knowledgeBaseIds.length === 0 ||
      input.anchors.length === 0
    ) {
      return [];
    }

    if (input.anchors.length > 100) {
      throw new Error(
        'Too many context enrichment anchors',
      );
    }

    const knowledgeBaseIds = Prisma.join(
      input.knowledgeBaseIds.map(
        (id) => Prisma.sql`${id}::uuid`,
      ),
    );

    const anchorConditions = Prisma.join(
      input.anchors.map((anchor) => {
        if (
          !Number.isInteger(anchor.chunkIndex) ||
          anchor.chunkIndex < 0
        ) {
          throw new Error(
            `Invalid anchor chunkIndex: ${anchor.chunkIndex}`,
          );
        }

        return Prisma.sql`
          (
            c.document_id = ${anchor.documentId}::uuid

            AND c.document_version_id =
              ${anchor.documentVersionId}::uuid

            AND (
              c.chunk_index = ${anchor.chunkIndex - 1}
              OR
              c.chunk_index = ${anchor.chunkIndex + 1}
            )
          )
        `;
      }),

      ' OR ',
    );

    return this.prisma.$queryRaw<
      AdjacentChunkRecord[]
    >(
      Prisma.sql`
        SELECT
          c.id::text AS "chunkId",
          c.chunk_index AS "chunkIndex",

          c.content AS "content",
          c.content_sha256 AS "contentSha256",
          c.token_count AS "tokenCount",

          c.start_index AS "startIndex",
          c.end_index AS "endIndex",

          c.section_path AS "sectionPath",
          c.structure_confidence AS "structureConfidence",
          c.page_number AS "pageNumber",

          d.tenant_id::text AS "tenantId",
          d.knowledge_base_id::text AS "knowledgeBaseId",
          d.id::text AS "documentId",
          d.name AS "documentName",

          dv.id::text AS "documentVersionId",
          dv.version_number AS "versionNumber",
          dv.version_label AS "versionLabel",

          dv.publication_status::text AS "publicationStatus",

          dv.published_at AS "publishedAt",
          dv.effective_from AS "effectiveFrom",
          dv.effective_to AS "effectiveTo"

        FROM chunks c

        INNER JOIN documents d
          ON d.id = c.document_id

        INNER JOIN knowledge_bases kb
          ON kb.id = d.knowledge_base_id
         AND kb.tenant_id = d.tenant_id

        INNER JOIN document_versions dv
          ON dv.id = c.document_version_id
         AND dv.document_id = c.document_id

        WHERE
          d.tenant_id = ${input.tenantId}::uuid

          AND d.knowledge_base_id IN (
            ${knowledgeBaseIds}
          )

          AND d.status = 'ACTIVE'
          AND d.deleted_at IS NULL

          AND kb.status = 'ACTIVE'

          AND dv.processing_status = 'INDEXED'

          AND (
            ${anchorConditions}
          )

        ORDER BY
          c.document_id,
          c.document_version_id,
          c.chunk_index
      `,
    );
  }
}