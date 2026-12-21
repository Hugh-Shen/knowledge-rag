import { Logger } from '@nestjs/common';

import {
  OnWorkerEvent,
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';

import {
  UnrecoverableError,
  type Job,
} from 'bullmq';

import {
  INDEXING_QUEUE_NAME,
  INDEX_DOCUMENT_JOB_NAME,
  indexDocumentJobPayloadSchema,
} from '@knowledge-rag/contracts';

@Processor(INDEXING_QUEUE_NAME)
export class IndexingJobProcessor extends WorkerHost {
  private readonly logger = new Logger(IndexingJobProcessor.name);

  async process(
    job: Job<unknown, void, string>,
  ): Promise<void> {
    // 确认任务类型
    if (job.name !== INDEX_DOCUMENT_JOB_NAME) {
      throw new UnrecoverableError(
        `Unsupported job name: ${job.name}`,
      );
    }

    // 消费者侧再次校验，不能完全信任 Redis 中的数据
    const result = indexDocumentJobPayloadSchema.safeParse(
      job.data,
    );

    if (!result.success) {
      // Payload 格式错误属于不可恢复错误，不需要重复重试
      throw new UnrecoverableError(
        `Invalid indexing job payload: ${result.error.message}`,
      );
    }

    const payload = result.data;

    this.logger.log(
      `Received indexing job: ${job.id}`,
    );

    this.logger.log(
      `Document: ${payload.documentId}, Version: ${payload.documentVersionId}`,
    );

    await job.updateProgress(100);

    this.logger.log(
      `Indexing job payload validated: ${payload.indexingJobId}`,
    );

    // 本节只验证队列通信。
    // 实际解析、Chunking、Embedding 和向量写入
    // 在后续 Document Ingestion Pipeline 中实现。
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<unknown, void, string>): void {
    this.logger.log(
      `Job completed: ${job.id}`,
    );
  }

  @OnWorkerEvent('failed')
  onFailed(
    job: Job<unknown, void, string> | undefined,
    error: Error,
  ): void {
    this.logger.error(
      `Job failed: ${job?.id ?? 'unknown'}, ${error.message}`,
      error.stack,
    );
  }
}