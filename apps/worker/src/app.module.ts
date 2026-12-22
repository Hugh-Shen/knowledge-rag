import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggingModule } from '@knowledge-rag/config/logging';
import { DatabaseModule } from '@knowledge-rag/database';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { WorkerConfigModule } from './config/config.module.js';
import { IndexingQueueModule } from './queue/indexing-queue.module.js';

@Module({
  imports: [
    WorkerConfigModule,
    LoggingModule,
    // Worker 进程拥有自己的 PrismaClient。
    DatabaseModule.forRootAsync({
      imports: [WorkerConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connectionString:
          configService.getOrThrow<string>('DATABASE_URL'),
      }),
    }),
    IndexingQueueModule,
  ],

  controllers: [
    AppController,
  ],

  providers: [
    AppService,
  ],
})
export class AppModule {}