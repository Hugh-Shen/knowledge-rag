import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';

import { defineConfig, env } from 'prisma/config';

// Prisma Config 文件位于 packages/database。
// 向上两级，定位 Monorepo 根目录的 .env。
loadEnv({
  path: resolve(import.meta.dirname, '../../.env'),
});

export default defineConfig({
  // Schema 路径相对于当前 Prisma Config 文件。
  schema: 'prisma/schema.prisma',

  // Migration 文件统一保存在 packages/database/prisma/migrations。
  migrations: {
    path: 'prisma/migrations',
  },

  // Prisma CLI 使用根目录 .env 中的 DATABASE_URL。
  datasource: {
    url: env('DATABASE_URL'),
  },
});