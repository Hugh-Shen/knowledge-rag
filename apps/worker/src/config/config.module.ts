import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { loadWorkerConfig } from './configuration.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['../../.env'],
      validate: (config) => loadWorkerConfig(config),
    }),
  ],
})
export class WorkerConfigModule {}