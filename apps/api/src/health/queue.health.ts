import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { Queue } from 'bullmq';

import { INDEXING_QUEUE_NAME } from '@knowledge-rag/contracts';

@Injectable()
export class QueueHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,

    @InjectQueue(INDEXING_QUEUE_NAME)
    private readonly queue: Queue,
  ) {}

  isHealthy(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(() => this.queue.getWaitingCount())
      .withSuccessData((waitingCount) => ({
        waitingCount,
      }))
      .withTimeout('1s');
  }
}