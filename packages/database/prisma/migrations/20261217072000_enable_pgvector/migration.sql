-- 在当前数据库中启用 pgvector。
-- IF NOT EXISTS 保证扩展已经存在时不会重复创建。
CREATE EXTENSION IF NOT EXISTS vector;