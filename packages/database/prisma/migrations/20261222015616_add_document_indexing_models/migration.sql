-- CreateEnum
CREATE TYPE "document_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "document_version_processing_status" AS ENUM ('UPLOADED', 'PROCESSING', 'INDEXED', 'FAILED');

-- CreateEnum
CREATE TYPE "document_version_publication_status" AS ENUM ('DRAFT', 'PUBLISHED', 'SUPERSEDED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "indexing_job_type" AS ENUM ('INDEX', 'REINDEX');

-- CreateEnum
CREATE TYPE "indexing_job_status" AS ENUM ('QUEUED', 'PROCESSING', 'RETRYING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "knowledge_base_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" VARCHAR(500),
    "status" "document_status" NOT NULL DEFAULT 'ACTIVE',
    "archived_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "version_label" VARCHAR(80),
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(127) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "storage_key" VARCHAR(512) NOT NULL,
    "canonical_text" TEXT,
    "canonical_text_sha256" CHAR(64),
    "parser_metadata" JSONB,
    "processing_status" "document_version_processing_status" NOT NULL DEFAULT 'UPLOADED',
    "publication_status" "document_version_publication_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(3),
    "effective_from" TIMESTAMPTZ(3),
    "effective_to" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chunks" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "document_version_id" UUID NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "content_sha256" CHAR(64) NOT NULL,
    "token_count" INTEGER NOT NULL,
    "start_index" INTEGER NOT NULL,
    "end_index" INTEGER NOT NULL,
    "section_path" JSONB,
    "structure_confidence" DOUBLE PRECISION,
    "page_number" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indexing_jobs" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "document_version_id" UUID NOT NULL,
    "type" "indexing_job_type" NOT NULL DEFAULT 'INDEX',
    "status" "indexing_job_status" NOT NULL DEFAULT 'QUEUED',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "idempotency_key" VARCHAR(160),
    "bullmq_job_id" VARCHAR(200),
    "last_error_code" VARCHAR(100),
    "last_error_message" TEXT,
    "started_at" TIMESTAMPTZ(3),
    "last_attempt_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "indexing_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "documents_tenant_kb_status_idx" ON "documents"("tenant_id", "knowledge_base_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_storage_key_key" ON "document_versions"("storage_key");

-- CreateIndex
CREATE INDEX "document_versions_document_publication_idx" ON "document_versions"("document_id", "publication_status");

-- CreateIndex
CREATE INDEX "document_versions_document_processing_idx" ON "document_versions"("document_id", "processing_status");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_document_version_number_key" ON "document_versions"("document_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_id_document_id_key" ON "document_versions"("id", "document_id");

-- CreateIndex
CREATE INDEX "chunks_document_version_order_idx" ON "chunks"("document_id", "document_version_id", "chunk_index");

-- CreateIndex
CREATE INDEX "chunks_version_text_range_idx" ON "chunks"("document_version_id", "start_index", "end_index");

-- CreateIndex
CREATE UNIQUE INDEX "chunks_version_chunk_index_key" ON "chunks"("document_version_id", "chunk_index");

-- CreateIndex
CREATE UNIQUE INDEX "indexing_jobs_idempotency_key_key" ON "indexing_jobs"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "indexing_jobs_bullmq_job_id_key" ON "indexing_jobs"("bullmq_job_id");

-- CreateIndex
CREATE INDEX "indexing_jobs_document_created_idx" ON "indexing_jobs"("document_id", "created_at");

-- CreateIndex
CREATE INDEX "indexing_jobs_status_created_idx" ON "indexing_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "indexing_jobs_version_status_idx" ON "indexing_jobs"("document_version_id", "status");

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_knowledge_base_id_tenant_id_fkey" FOREIGN KEY ("knowledge_base_id", "tenant_id") REFERENCES "knowledge_bases"("id", "tenant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_document_version_id_document_id_fkey" FOREIGN KEY ("document_version_id", "document_id") REFERENCES "document_versions"("id", "document_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indexing_jobs" ADD CONSTRAINT "indexing_jobs_document_version_id_document_id_fkey" FOREIGN KEY ("document_version_id", "document_id") REFERENCES "document_versions"("id", "document_id") ON DELETE CASCADE ON UPDATE CASCADE;
