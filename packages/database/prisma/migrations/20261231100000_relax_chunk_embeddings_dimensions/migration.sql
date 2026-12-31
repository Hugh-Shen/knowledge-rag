-- `chunk_embeddings.dimensions` 此前被写死为 1536，
-- 这与列类型 vector(1536) 重复，且会阻止应用层使用可配置维度。
--
-- 向量维度的一致性实际由 `embedding` 列的 vector(n) 类型保证：
-- 写入维度不匹配的向量会被 PostgreSQL 直接拒绝。
-- 因此这里移除重复的硬编码约束，只保留基础合法性校验。
--
-- 注意：pgvector 要求向量索引的列必须声明固定维度，
-- 因此切换维度时仍需一次迁移：
--   ALTER TABLE "chunk_embeddings"
--     ALTER COLUMN "embedding" TYPE vector(<新维度>);
--   REINDEX INDEX "chunk_embeddings_embedding_hnsw_idx";
-- 并且需要重新为所有 Chunk 生成新模型的向量。

ALTER TABLE "chunk_embeddings"
  DROP CONSTRAINT IF EXISTS "chunk_embeddings_dimensions_check";

ALTER TABLE "chunk_embeddings"
  ADD CONSTRAINT "chunk_embeddings_dimensions_check"
  CHECK ("dimensions" > 0);
