/*
  Warnings:

  - You are about to drop the column `knowledge_base_id` on the `conversations` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "conversations" DROP CONSTRAINT "conversations_knowledge_base_id_tenant_id_fkey";

-- DropIndex
DROP INDEX "conversations_kb_activity_idx";

-- AlterTable
ALTER TABLE "conversations" DROP COLUMN "knowledge_base_id";
