-- CreateEnum
CREATE TYPE "knowledge_base_status" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "knowledge_base_role" AS ENUM ('ADMIN', 'EDITOR', 'VIEWER');

-- CreateTable
CREATE TABLE "knowledge_bases" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "status" "knowledge_base_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "knowledge_bases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_base_memberships" (
    "knowledge_base_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "knowledge_base_role" NOT NULL,
    "status" "membership_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "knowledge_base_memberships_pkey" PRIMARY KEY ("knowledge_base_id","user_id")
);

-- CreateIndex
CREATE INDEX "knowledge_bases_tenant_status_idx" ON "knowledge_bases"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_bases_id_tenant_id_key" ON "knowledge_bases"("id", "tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_bases_tenant_slug_key" ON "knowledge_bases"("tenant_id", "slug");

-- CreateIndex
CREATE INDEX "knowledge_base_memberships_user_status_idx" ON "knowledge_base_memberships"("user_id", "status");

-- AddForeignKey
ALTER TABLE "knowledge_bases" ADD CONSTRAINT "knowledge_bases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_base_memberships" ADD CONSTRAINT "knowledge_base_memberships_knowledge_base_id_tenant_id_fkey" FOREIGN KEY ("knowledge_base_id", "tenant_id") REFERENCES "knowledge_bases"("id", "tenant_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_base_memberships" ADD CONSTRAINT "knowledge_base_memberships_tenant_id_user_id_fkey" FOREIGN KEY ("tenant_id", "user_id") REFERENCES "tenant_memberships"("tenant_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;
