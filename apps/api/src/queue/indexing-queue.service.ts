import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';

import {
  INDEXING_QUEUE_NAME,
  INDEX_DOCUMENT_JOB_NAME,
  indexDocumentJobPayloadSchema,
  type IndexDocumentJobPayload,
} from '@knowledge-rag/contracts';

@Injectable()
export class IndexingQueueService {
  constructor(
    @InjectQueue(INDEXING_QUEUE_NAME)
    private readonly indexingQueue: Queue,
  ) {}

  async enqueueDocumentIndexing(
    input: IndexDocumentJobPayload,
  ) {
    // 生产者侧校验，防止错误数据进入 Redis
    const payload = indexDocumentJobPayloadSchema.parse(input);

    const job = await this.indexingQueue.add(
      INDEX_DOCUMENT_JOB_NAME,
      payload,
      {
        // 一个 IndexingJob 对应一个稳定的 BullMQ Job ID
        jobId: `index-${payload.indexingJobId}`,
      },
    );

    return {
      indexingJobId: payload.indexingJobId,
      queueName: INDEXING_QUEUE_NAME,
      bullmqJobId: String(job.id),
      state: await job.getState(),
    };
  }
}