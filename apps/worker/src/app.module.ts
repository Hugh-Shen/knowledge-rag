import { Module } from '@nestjs/common';
import { LoggingModule } from '@knowledge-rag/config/logging';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { WorkerConfigModule } from './config/config.module.js';
import { IndexingQueueModule } from './queue/indexing-queue.module.js';

@Module({
  imports: [
    WorkerConfigModule,
    LoggingModule,
    IndexingQueueModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}