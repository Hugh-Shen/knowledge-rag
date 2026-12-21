import { Controller, NotFoundException, Post } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';

import { IndexingQueueService } from './indexing-queue.service.js';

@Controller('dev/queue')
export class QueueSmokeTestController {
  constructor(
    private readonly configService: ConfigService,
    private readonly indexingQueueService: IndexingQueueService,
  ) {}

  @Post('smoke-test')
  async smokeTest() {
    // 测试接口只允许在 development 环境使用
    if (this.configService.get<string>('NODE_ENV') !== 'development') {
      throw new NotFoundException();
    }

    const indexingJobId = randomUUID();

    return this.indexingQueueService.enqueueDocumentIndexing({
      schemaVersion: 1,
      indexingJobId,
      documentId: randomUUID(),
      documentVersionId: randomUUID(),
      storageKey: `__smoke_test__/${indexingJobId}.txt`,
    });
  }
}
