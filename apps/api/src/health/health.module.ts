import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { IndexingQueueModule } from '../queue/indexing-queue.module.js';
import { HealthController } from './health.controller.js';
import { DatabaseHealthIndicator } from './database.health.js';
import { QueueHealthIndicator } from './queue.health.js';

@Module({
  imports: [
    TerminusModule,
    IndexingQueueModule,
  ],
  controllers: [
    HealthController,
  ],
  providers: [
    DatabaseHealthIndicator,
    QueueHealthIndicator,
  ],
})
export class HealthModule {}