import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';

import { AppConfigModule } from '../config/config.module.js';
import { IndexingQueueModule } from '../queue/indexing-queue.module.js';

import { HealthController } from './health.controller.js';
import { DatabaseHealthIndicator } from './database.health.js';
import { QueueHealthIndicator } from './queue.health.js';

@Module({
  imports: [
    AppConfigModule,
    TerminusModule,
    IndexingQueueModule,
  ],
  controllers: [HealthController],
  providers: [
    DatabaseHealthIndicator,
    QueueHealthIndicator,
  ],
})
export class HealthModule {}