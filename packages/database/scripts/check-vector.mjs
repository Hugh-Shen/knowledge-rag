import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

import { createDatabaseClient } from '../dist/index.js';

loadEnv({
  path: resolve(import.meta.dirname, '../../../.env'),
});

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const prisma = createDatabaseClient({
  connectionString,
});

try {
  await prisma.$connect();

  // 构造 1536 维测试向量。
  // 这里只用于验证 pgvector 的维度与计算能力，
  // 不代表真实 Embedding 模型的输出。
  const vector = `[${Array(1536).fill(0.1).join(',')}]`;

  const result = await prisma.$queryRaw`
    SELECT
      vector_dims(${vector}::vector)::int AS dimension,
      ${vector}::vector <=> ${vector}::vector AS distance,
      1 - (
        ${vector}::vector <=> ${vector}::vector
      ) AS similarity
  `;

  console.log('Vector check successful:', result);
} catch (error) {
  console.error('Vector check failed:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}