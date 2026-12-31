<script setup lang="ts">
import { FileText } from 'lucide-vue-next'

import type { GenerationCitation } from '@knowledge-rag/contracts'

import { Badge } from '@/components/ui/badge'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  citations: GenerationCitation[]
  highlightedEvidenceId: string | null
}>()

function formatVersion(citation: GenerationCitation): string {
  return citation.versionLabel ?? `v${citation.versionNumber}`
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent side="right" class="sm:max-w-lg">
      <SheetHeader>
        <SheetTitle>引用来源</SheetTitle>
        <SheetDescription>
          以下来源由服务端映射并完成权限校验，前端不拼接文档链接。
        </SheetDescription>
      </SheetHeader>

      <div v-if="props.citations.length === 0" class="text-sm text-muted-foreground">
        本次回答没有可展示的引用来源。
      </div>

      <div v-else class="flex flex-col gap-3">
        <div
          v-for="citation in props.citations"
          :key="citation.evidenceId"
          :class="
            cn(
              'rounded-lg border p-3 text-sm transition-colors',
              citation.evidenceId === props.highlightedEvidenceId
                ? 'border-primary bg-primary/5'
                : 'border-border',
            )
          "
        >
          <div class="flex items-start gap-2">
            <FileText class="mt-0.5 size-4 shrink-0 text-muted-foreground" />

            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">{{ citation.documentName }}</p>

              <div class="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary">{{ formatVersion(citation) }}</Badge>

                <Badge v-for="page in citation.pageNumbers" :key="page" variant="outline">
                  第 {{ page }} 页
                </Badge>

                <Badge variant="outline">{{ citation.chunkIds.length }} 片段</Badge>
              </div>

              <p class="mt-2 text-xs text-muted-foreground">
                证据 ID：{{ citation.evidenceId }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
