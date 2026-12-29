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

  chunks: Array<{
    chunkId: string;
    contentSha256: string;
  }>;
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
        vector.length !== 1536 ||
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

  private validateRecord(
    record: ChunkEmbeddingRecord,
  ): void {
    if (record.dimensions !== 1536) {
      throw new Error(
        `Invalid embedding dimensions: ${record.dimensions}`,
      );
    }

    if (record.vector.length !== 1536) {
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