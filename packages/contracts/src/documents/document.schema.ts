import { z } from 'zod';

export const DocumentStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);

export type DocumentStatus = z.infer<
  typeof DocumentStatusSchema
>;

export const DocumentProcessingStatusSchema = z.enum([
  'UPLOADED',
  'PROCESSING',
  'INDEXED',
  'FAILED',
]);

export type DocumentProcessingStatus = z.infer<
  typeof DocumentProcessingStatusSchema
>;

export const DocumentPublicationStatusSchema = z.enum([
  'DRAFT',
  'PUBLISHED',
  'SUPERSEDED',
  'WITHDRAWN',
]);

export type DocumentPublicationStatus = z.infer<
  typeof DocumentPublicationStatusSchema
>;

export const IndexingJobTypeSchema = z.enum(['INDEX', 'REINDEX']);

export type IndexingJobType = z.infer<
  typeof IndexingJobTypeSchema
>;

export const IndexingJobStatusSchema = z.enum([
  'QUEUED',
  'PROCESSING',
  'RETRYING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

export type IndexingJobStatus = z.infer<
  typeof IndexingJobStatusSchema
>;

/**
 * 文档列表中的索引任务摘要。
 */
export const DocumentIndexingJobSummarySchema = z.object({
  id: z.string().min(1),
  type: IndexingJobTypeSchema,
  status: IndexingJobStatusSchema,
  lastErrorCode: z.string().nullable(),
  createdAt: z.string(),
});

export type DocumentIndexingJobSummary = z.infer<
  typeof DocumentIndexingJobSummarySchema
>;

/**
 * 文档列表中的版本摘要。
 */
export const DocumentVersionSummarySchema = z.object({
  id: z.string().min(1),
  versionNumber: z.number().int(),
  originalFilename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int(),
  processingStatus: DocumentProcessingStatusSchema,
  publicationStatus: DocumentPublicationStatusSchema,
  createdAt: z.string(),

  indexingJobs: z.array(DocumentIndexingJobSummarySchema),
});

export type DocumentVersionSummary = z.infer<
  typeof DocumentVersionSummarySchema
>;

/**
 * 文档列表项。
 *
 * versions 在列表接口中只包含最新版本。
 */
export const DocumentListItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  status: DocumentStatusSchema,
  archivedAt: z.string().nullable(),

  createdAt: z.string(),
  updatedAt: z.string(),

  versions: z.array(DocumentVersionSummarySchema),
});

export type DocumentListItem = z.infer<
  typeof DocumentListItemSchema
>;

export const DocumentListResponseSchema = z.array(
  DocumentListItemSchema,
);

export type DocumentListResponse = z.infer<
  typeof DocumentListResponseSchema
>;

/**
 * 上传或重新索引接口返回的结果。
 */
export const DocumentUploadResultSchema = z.object({
  document: z.object({
    id: z.string().min(1),
  }),

  documentVersion: z.object({
    id: z.string().min(1),
    versionNumber: z.number().int(),
    originalFilename: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int(),
    processingStatus: z.string(),
    publicationStatus: z.string(),
  }),

  indexingJob: z.object({
    id: z.string().min(1),
    type: z.string(),
    status: z.string(),
    bullmqJobId: z.string().nullable(),
    queueState: z.string().nullable(),
    retryable: z.boolean(),
  }),
});

export type DocumentUploadResult = z.infer<
  typeof DocumentUploadResultSchema
>;

export const DeleteDocumentResponseSchema = z.object({
  deleted: z.literal(true),
  documentId: z.string().min(1),
});

export type DeleteDocumentResponse = z.infer<
  typeof DeleteDocumentResponseSchema
>;

/**
 * 修改文档逻辑名称。
 */
export const RenameDocumentRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
  })
  .strict();

export type RenameDocumentRequest = z.infer<
  typeof RenameDocumentRequestSchema
>;
