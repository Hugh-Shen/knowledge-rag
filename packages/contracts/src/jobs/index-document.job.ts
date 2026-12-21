import { z } from 'zod';

export const INDEXING_QUEUE_NAME = 'document-indexing';

export const INDEX_DOCUMENT_JOB_NAME = 'document.index';

export const indexDocumentJobPayloadSchema = z
  .object({
    schemaVersion: z.literal(1),

    // 一次索引任务的业务 ID
    indexingJobId: z.string().min(1),

    // Document 业务实体 ID
    documentId: z.string().min(1),

    // 本次任务对应的文档版本 ID
    documentVersionId: z.string().min(1),

    // 原始文件的存储定位标识
    storageKey: z.string().trim().min(1),
  })
  .strict();

export type IndexDocumentJobPayload = z.infer<
  typeof indexDocumentJobPayloadSchema
>;