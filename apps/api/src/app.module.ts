import { Module } from '@nestjs/common';

import { LoggingModule } from '@knowledge-rag/config/logging';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AppConfigModule } from './config/config.module.js';
import { IndexingQueueModule } from './queue/indexing-queue.module.js';
import { HealthModule } from './health/health.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

@Module({
  imports: [
    AppConfigModule,
    LoggingModule,
    IndexingQueueModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [AppService, AllExceptionsFilter],
})
export class AppModule {}