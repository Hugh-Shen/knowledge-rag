import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

import { createDatabaseClient } from '../dist/index.js';

// scripts 位于 packages/database/scripts，
// 向上三级定位 Monorepo 根目录的 .env。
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

  const result = await prisma.$queryRaw`
    SELECT 1::int AS value
  `;

  console.log('Database connection successful:', result);
} catch (error) {
  console.error('Database connection failed:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}