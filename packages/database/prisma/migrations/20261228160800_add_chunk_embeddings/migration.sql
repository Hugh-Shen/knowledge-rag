-- 每个 Chunk 可以对应不同 Embedding Model 的向量。
-- 同一个 Chunk + Model 只保留一份有效向量。

CREATE TABLE "chunk_embeddings" (
    "chunk_id" UUID NOT NULL,

    "embedding_model" VARCHAR(120) NOT NULL,

    "dimensions" SMALLINT NOT NULL,

    "content_sha256" CHAR(64) NOT NULL,

    "embedding" vector(1536) NOT NULL,

    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chunk_embeddings_pkey"
      PRIMARY KEY ("chunk_id", "embedding_model"),

    CONSTRAINT "chunk_embeddings_chunk_id_fkey"
      FOREIGN KEY ("chunk_id")
      REFERENCES "chunks"("id")
      ON DELETE CASCADE
      ON UPDATE CASCADE,

    CONSTRAINT "chunk_embeddings_dimensions_check"
      CHECK ("dimensions" = 1536)
);

-- 按模型过滤向量，辅助多模型共存时的查询。
CREATE INDEX "chunk_embeddings_model_idx"
ON "chunk_embeddings" ("embedding_model");

-- 使用余弦距离的 HNSW 索引。
CREATE INDEX "chunk_embeddings_embedding_hnsw_idx"
ON "chunk_embeddings"
USING hnsw ("embedding" vector_cosine_ops)
WITH (
    m = 16,
    ef_construction = 64
);