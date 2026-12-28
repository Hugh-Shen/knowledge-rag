import { Logger, UnsupportedMediaTypeException } from '@nestjs/common';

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

import {
  DocumentIngestionService,
  IngestionInvariantError,
} from '../ingestion/document-ingestion.service.js';

@Processor(INDEXING_QUEUE_NAME)
export class IndexingJobProcessor extends WorkerHost {
  private readonly logger = new Logger(
    IndexingJobProcessor.name,
  );

  constructor(
    private readonly ingestionService: DocumentIngestionService,
  ) {
    super();
  }

  async process(
    job: Job<unknown, void, string>,
  ): Promise<void> {
    if (job.name !== INDEX_DOCUMENT_JOB_NAME) {
      throw new UnrecoverableError(
        `Unsupported job name: ${job.name}`,
      );
    }

    const result = indexDocumentJobPayloadSchema.safeParse(
      job.data,
    );

    if (!result.success) {
      throw new UnrecoverableError(
        `Invalid indexing job payload: ${result.error.message}`,
      );
    }

    const payload = result.data;

    this.logger.log(
      `Start ingestion: indexingJobId=${payload.indexingJobId}, ` +
      `documentId=${payload.documentId}, ` +
      `documentVersionId=${payload.documentVersionId}`,
    );

    try {
      const state = await this.ingestionService.process(
        payload,

        async (progress) => {
          await job.updateProgress(progress);
        },
      );

      this.logger.log(
        `Ingestion ${state.toLowerCase()}: ` +
        `indexingJobId=${payload.indexingJobId}`,
      );
    } catch (error) {
      if (error instanceof IngestionInvariantError) {
        throw new UnrecoverableError(error.message);
      }

      const unrecoverable =error instanceof UnsupportedMediaTypeException;

      const attempts = job.opts.attempts ?? 1;

      const willRetry =
        !unrecoverable &&
        job.attemptsMade + 1 < attempts;

      await this.ingestionService.markFailure({
        payload,
        error,
        willRetry,
      });

      if (unrecoverable) {
        throw new UnrecoverableError(
          error.message,
        );
      }

      throw error;
    }
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<unknown, void, string>): void {
    this.logger.log(
      `BullMQ job completed: ${job.id}`,
    );
  }

  @OnWorkerEvent('failed')
  onFailed(
    job: Job<unknown, void, string> | undefined,
    error: Error,
  ): void {
    this.logger.error(
      `BullMQ job failed: ${job?.id ?? 'unknown'}, ` +
      `${error.message}`,
      error.stack,
    );
  }
}