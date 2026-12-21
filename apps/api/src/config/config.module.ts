import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { loadApiConfig } from './configuration.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,

      // 当前本地开发约定：从 Monorepo 根目录读取 .env。
      // Turbo 从 apps/api 包目录执行 dev 任务时，
      // ../../.env 指向仓库根目录。
      envFilePath: ['../../.env'],

      // 在应用启动阶段统一验证配置。
      validate: (config) => loadApiConfig(config),
    }),
  ],
})
export class AppConfigModule {}