import { Injectable } from '@nestjs/common';

import {
  Prisma,
} from '../generated/prisma/client.js';

import {
  PrismaService,
} from '../prisma.service.js';

export interface ChunkEmbeddingRecord {
  chunkId: string;
  embeddingModel: string;
  dimensions: number;
  contentSha256: string;
  vector: readonly number[];
}

export interface ExistingEmbeddingInput {
  model: string;

  /**
   * 当前 Embedding 模型的向量维度。
   */
  dimensions: number;

  chunks: Array<{
    chunkId: string;
    contentSha256: string;
  }>;
}

export interface VectorSearchInput {
  tenantId: string;

  knowledgeBaseIds: readonly string[];

  model: string;

  /**
   * 当前 Embedding 模型的向量维度。
   *
   * 与 model 一起用于定位同一模型空间下的向量。
   */
  dimensions: number;

  queryVector: readonly number[];

  limit: number;

  efSearch?: number;
}

export interface VectorSearchCandidate {
  chunkId: string;
  chunkIndex: number;

  content: string;
  contentSha256: string;
  tokenCount: number;

  startIndex: number;
  endIndex: number;

  sectionPath?: readonly string[];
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

  cosineDistance: number;
}

interface VectorSearchRow
  extends Omit<VectorSearchCandidate, 'sectionPath'> {
  sectionPath: unknown;
}

function parseSectionPath(
  value: unknown,
): readonly string[] | undefined {
  let parsed = value;

  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return undefined;
    }
  }

  if (!Array.isArray(parsed)) {
    return undefined;
  }

  const path = parsed.filter(
    (item): item is string =>
      typeof item === 'string',
  );

  return path.length > 0 ? path : undefined;
}

@Injectable()
export class VectorRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 查询当前版本中可以复用的向量。
   *
   * 必须同时匹配：
   * - Chunk ID
   * - Embedding Model
   * - Chunk Content Hash
   */
  async findExisting(
    input: ExistingEmbeddingInput,
  ): Promise<Map<string, readonly number[]>> {
    if (input.chunks.length === 0) {
      return new Map();
    }

    const expectedHashes = new Map(
      input.chunks.map((chunk) => [
        chunk.chunkId,
        chunk.contentSha256,
      ]),
    );

    const chunkIds = input.chunks.map(
      (chunk) => chunk.chunkId,
    );

    const rows = await this.prisma.$queryRaw<
      Array<{
        chunkId: string;
        contentSha256: string;
        embeddingText: string;
      }>
    >(
      Prisma.sql`
        SELECT
          chunk_id::text AS "chunkId",
          content_sha256 AS "contentSha256",
          embedding::text AS "embeddingText"
        FROM chunk_embeddings
        WHERE embedding_model = ${input.model}
          AND chunk_id IN (
            ${Prisma.join(
              chunkIds.map(
                (id) => Prisma.sql`${id}::uuid`,
              ),
            )}
          )
      `,
    );

    const result = new Map<
      string,
      readonly number[]
    >();

    for (const row of rows) {
      const expectedHash = expectedHashes.get(
        row.chunkId,
      );

      if (
        !expectedHash ||
        expectedHash !== row.contentSha256
      ) {
        continue;
      }

      const vector = JSON.parse(
        row.embeddingText,
      ) as number[];

      if (
        vector.length !== input.dimensions ||
        !vector.every(Number.isFinite)
      ) {
        throw new Error(
          `Stored embedding is invalid: ${row.chunkId}`,
        );
      }

      result.set(row.chunkId, vector);
    }

    return result;
  }

  /**
   * 在调用方的事务中批量写入向量。
   *
   * 由 DocumentIngestionRepository 负责事务边界，
   * 本方法只负责向量持久化。
   */
  async upsertInTransaction(
    tx: Prisma.TransactionClient,
    records: readonly ChunkEmbeddingRecord[],
  ): Promise<void> {
    if (records.length === 0) {
      return;
    }

    const batchSize = 250;

    for (
      let start = 0;
      start < records.length;
      start += batchSize
    ) {
      const batch = records.slice(
        start,
        start + batchSize,
      );

      const values = batch.map((record) => {
        this.validateRecord(record);

        return Prisma.sql`
          (
            ${record.chunkId}::uuid,
            ${record.embeddingModel},
            ${record.dimensions},
            ${record.contentSha256},
            ${JSON.stringify(record.vector)}::vector,
            NOW(),
            NOW()
          )
        `;
      });

      await tx.$executeRaw(
        Prisma.sql`
          INSERT INTO chunk_embeddings (
            chunk_id,
            embedding_model,
            dimensions,
            content_sha256,
            embedding,
            created_at,
            updated_at
          )
          VALUES ${Prisma.join(values)}
          ON CONFLICT (chunk_id, embedding_model)
          DO UPDATE SET
            dimensions = EXCLUDED.dimensions,
            content_sha256 = EXCLUDED.content_sha256,
            embedding = EXCLUDED.embedding,
            updated_at = NOW()
          WHERE
            chunk_embeddings.content_sha256
              IS DISTINCT FROM EXCLUDED.content_sha256
            OR chunk_embeddings.dimensions
              <> EXCLUDED.dimensions
        `,
      );
    }
  }

  /**
   * 根据 Query Vector 检索候选 Chunk。
   *
   * 重要：
   * tenantId 和 knowledgeBaseIds 必须来自服务端
   * 已验证的 KnowledgeBaseScopeResolver。
   *
   * 本方法不接受任何来自客户端的权限范围。
   */
  async searchCandidates(
    input: VectorSearchInput,
  ): Promise<VectorSearchCandidate[]> {
    if (input.knowledgeBaseIds.length === 0) {
      return [];
    }

    if (
      input.queryVector.length !== input.dimensions ||
      !input.queryVector.every(Number.isFinite)
    ) {
      throw new Error(
        'Invalid query embedding vector',
      );
    }

    if (!input.model.trim()) {
      throw new Error(
        'Embedding model must not be empty',
      );
    }

    if (
      !Number.isInteger(input.limit) ||
      input.limit < 1 ||
      input.limit > 200
    ) {
      throw new Error(
        'Vector search limit must be between 1 and 200',
      );
    }

    const efSearch = input.efSearch ?? 100;

    if (
      !Number.isInteger(efSearch) ||
      efSearch < 1 ||
      efSearch > 1000
    ) {
      throw new Error(
        'Invalid HNSW ef_search value',
      );
    }

    const knowledgeBaseParams = Prisma.join(
      input.knowledgeBaseIds.map(
        (id) => Prisma.sql`${id}::uuid`,
      ),
    );

    const vectorLiteral = JSON.stringify(
      input.queryVector,
    );

    const rows = await this.prisma.$transaction(
      async (tx) => {
        // 只在当前事务中调整 HNSW 参数。
        // true 表示事务结束后自动恢复。
        await tx.$queryRaw(
          Prisma.sql`
            SELECT
              set_config(
                'hnsw.ef_search',
                ${String(efSearch)},
                true
              ),
              set_config(
                'hnsw.iterative_scan',
                'strict_order',
                true
              )
          `,
        );

        return tx.$queryRaw<VectorSearchRow[]>(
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
              dv.effective_to AS "effectiveTo",

              (
                ce.embedding <=> ${vectorLiteral}::vector
              )::double precision AS "cosineDistance"

            FROM chunk_embeddings ce

            INNER JOIN chunks c
              ON c.id = ce.chunk_id

            INNER JOIN documents d
              ON d.id = c.document_id

            INNER JOIN knowledge_bases kb
              ON kb.id = d.knowledge_base_id
             AND kb.tenant_id = d.tenant_id

            INNER JOIN document_versions dv
              ON dv.id = c.document_version_id
             AND dv.document_id = c.document_id

            WHERE
              ce.embedding_model = ${input.model}
              AND ce.dimensions = ${input.dimensions}

              AND d.tenant_id = ${input.tenantId}::uuid

              AND d.knowledge_base_id IN (
                ${knowledgeBaseParams}
              )

              AND d.status = 'ACTIVE'
              AND d.deleted_at IS NULL

              AND kb.status = 'ACTIVE'

              AND dv.processing_status = 'INDEXED'

            ORDER BY
              ce.embedding <=> ${vectorLiteral}::vector ASC

            LIMIT ${input.limit}
          `,
        );
      },
    );

    return rows.map((row) => ({
      ...row,

      sectionPath: parseSectionPath(
        row.sectionPath,
      ),

      cosineDistance: Number(row.cosineDistance),
    }));
  }

  private validateRecord(
    record: ChunkEmbeddingRecord,
  ): void {
    if (
      !Number.isInteger(record.dimensions) ||
      record.dimensions <= 0
    ) {
      throw new Error(
        `Invalid embedding dimensions: ${record.dimensions}`,
      );
    }

    if (record.vector.length !== record.dimensions) {
      throw new Error(
        `Invalid vector length: ${record.vector.length}`,
      );
    }

    if (!record.vector.every(Number.isFinite)) {
      throw new Error(
        'Embedding contains non-finite values',
      );
    }

    if (
      !/^[a-f0-9]{64}$/i.test(record.contentSha256)
    ) {
      throw new Error(
        'Invalid content SHA-256',
      );
    }
  }
}