export interface DocumentAccessScope {
  userId: string;
  tenantId: string;
  knowledgeBaseId: string;
}

export interface DocumentUploadResult {
  document: {
    id: string;
  };

  documentVersion: {
    id: string;
    versionNumber: number;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    processingStatus: string;
    publicationStatus: string;
  };

  indexingJob: {
    id: string;
    type: string;
    status: string;
    bullmqJobId: string | null;
    queueState: string | null;
    retryable: boolean;
  };
}