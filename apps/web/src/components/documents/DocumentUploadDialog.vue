<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { Check, ChevronDown, FilePlus2, FileUp, LoaderCircle, RefreshCw } from 'lucide-vue-next'

import { IndexingJobStatusSchema } from '@knowledge-rag/contracts'
import type { DocumentListItem, IndexingJobStatus } from '@knowledge-rag/contracts'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { listKnowledgeBases } from '@/api/tenants'
import {
  listDocuments,
  reindexDocumentVersion,
  uploadDocumentWithProgress,
} from '@/api/documents'
import { queryKeys } from '@/composables/query-keys'
import { formatDateTime, formatFileSize } from '@/lib/format'
import { toErrorMessage } from '@/lib/http/api-error'
import { createIdempotencyKey } from '@/lib/idempotency'

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  (event: 'request-create'): void
}>()

const props = defineProps<{
  /** 当前租户，未登录时为 null。 */
  tenantId: string | null

  /** 全局选中的知识库，作为弹窗内的默认目标。 */
  preferredKnowledgeBaseId: string | null
}>()

const queryClient = useQueryClient()

const fileInput = ref<HTMLInputElement | null>(null)

const selectedFile = ref<File | null>(null)

const progress = ref(0)

/** 弹窗内独立选择的上传目标知识库。 */
const selectedKnowledgeBaseId = ref<string | null>(null)

/**
 * 只取可写入的知识库：
 * 服务端会按 capability = write 过滤掉用户只有 VIEWER 角色的知识库。
 */
const knowledgeBasesQuery = useQuery({
  queryKey: computed(() =>
    queryKeys.knowledgeBases(props.tenantId ?? 'unselected', 'write'),
  ),
  queryFn: () => {
    const tenantId = props.tenantId

    if (!tenantId) {
      throw new Error('尚未选择组织')
    }

    return listKnowledgeBases(tenantId, 'write')
  },
  enabled: computed(() => open.value && props.tenantId !== null),
})

const knowledgeBases = computed(() => knowledgeBasesQuery.data.value?.items ?? [])

const scope = computed(() => knowledgeBasesQuery.data.value?.scope ?? null)

const selectedKnowledgeBase = computed(
  () => knowledgeBases.value.find((item) => item.id === selectedKnowledgeBaseId.value) ?? null,
)

const isScopeReady = computed(
  () => props.tenantId !== null && selectedKnowledgeBaseId.value !== null,
)

const documentsQueryKey = computed(() =>
  queryKeys.documents(props.tenantId ?? 'unselected', selectedKnowledgeBaseId.value ?? 'none'),
)

const documentsQuery = useQuery({
  queryKey: documentsQueryKey,
  queryFn: () => {
    const { tenantId } = props
    const knowledgeBaseId = selectedKnowledgeBaseId.value

    if (!tenantId || !knowledgeBaseId) {
      throw new Error('尚未选择知识库')
    }

    return listDocuments(tenantId, knowledgeBaseId)
  },
  enabled: computed(() => open.value && isScopeReady.value),
})

const uploadMutation = useMutation({
  mutationFn: (file: File) => {
    const { tenantId } = props
    const knowledgeBaseId = selectedKnowledgeBaseId.value

    if (!tenantId || !knowledgeBaseId) {
      throw new Error('尚未选择知识库')
    }

    progress.value = 0

    return uploadDocumentWithProgress({
      tenantId,
      knowledgeBaseId,
      file,
      idempotencyKey: createIdempotencyKey(),
      onProgress: (percent) => {
        progress.value = percent
      },
    })
  },
  onSuccess: async () => {
    progress.value = 100
    await queryClient.invalidateQueries({ queryKey: documentsQueryKey.value })
  },
})

const reindexMutation = useMutation({
  mutationFn: (input: { documentId: string; documentVersionId: string }) => {
    const { tenantId } = props
    const knowledgeBaseId = selectedKnowledgeBaseId.value

    if (!tenantId || !knowledgeBaseId) {
      throw new Error('尚未选择知识库')
    }

    return reindexDocumentVersion({
      tenantId,
      knowledgeBaseId,
      documentId: input.documentId,
      documentVersionId: input.documentVersionId,
      idempotencyKey: createIdempotencyKey(),
    })
  },
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: documentsQueryKey.value })
  },
})

const knowledgeBasesErrorMessage = computed(() => {
  const error = knowledgeBasesQuery.error.value

  return error ? toErrorMessage(error) : null
})

const uploadErrorMessage = computed(() => {
  const error = uploadMutation.error.value

  return error ? toErrorMessage(error) : null
})

const uploadResultText = computed(() => {
  const result = uploadMutation.data.value

  if (!result) {
    return null
  }

  const status = IndexingJobStatusSchema.safeParse(result.indexingJob.status)

  const label = status.success ? indexingJobLabel(status.data) : result.indexingJob.status

  return `已上传 ${result.documentVersion.originalFilename}，索引任务状态：${label}。`
})

/**
 * 文档列表只展示最新版本与其最近的索引任务，
 * 避免模板里反复取数组末尾元素。
 */
interface DocumentRow {
  id: string
  name: string
  versionId: string | null
  versionLabel: string
  jobStatus: IndexingJobStatus | null
}

const documentRows = computed<DocumentRow[]>(() =>
  (documentsQuery.data.value ?? []).map((item: DocumentListItem) => {
    const version = item.versions.at(-1) ?? null

    const job = version?.indexingJobs.at(-1) ?? null

    return {
      id: item.id,
      name: item.name,
      versionId: version?.id ?? null,
      versionLabel: version
        ? `${version.originalFilename} · v${version.versionNumber} · ${formatFileSize(version.sizeBytes)} · ${formatDateTime(version.createdAt)}`
        : '暂无版本',
      jobStatus: job?.status ?? null,
    }
  }),
)

const INDEXING_JOB_LABEL: Record<IndexingJobStatus, string> = {
  QUEUED: '排队中',
  PROCESSING: '处理中',
  RETRYING: '重试中',
  COMPLETED: '已完成',
  FAILED: '失败',
  CANCELLED: '已取消',
}

function indexingJobLabel(status: IndexingJobStatus): string {
  return INDEXING_JOB_LABEL[status]
}

function indexingJobVariant(status: IndexingJobStatus): 'secondary' | 'warning' | 'destructive' {
  if (status === 'FAILED') {
    return 'destructive'
  }

  if (status === 'COMPLETED') {
    return 'secondary'
  }

  return 'warning'
}

/**
 * 可写入知识库列表变化时，
 * 优先保留全局选中项，否则回落到第一个可写入知识库。
 */
watch([knowledgeBases, open], ([items, isOpen]) => {
  if (!isOpen) {
    return
  }

  if (items.length === 0) {
    selectedKnowledgeBaseId.value = null
    return
  }

  const preferred = props.preferredKnowledgeBaseId

  if (preferred && items.some((item) => item.id === preferred)) {
    selectedKnowledgeBaseId.value = preferred
    return
  }

  if (!items.some((item) => item.id === selectedKnowledgeBaseId.value)) {
    selectedKnowledgeBaseId.value = items[0]?.id ?? null
  }
})

function selectKnowledgeBase(knowledgeBaseId: string): void {
  selectedKnowledgeBaseId.value = knowledgeBaseId

  // 切换知识库后重置当前上传状态，避免把 A 库的结果展示在 B 库下。
  selectedFile.value = null
  progress.value = 0
  uploadMutation.reset()
}

function pickFile(): void {
  fileInput.value?.click()
}

function handleFileChange(event: Event): void {
  const input = event.target as HTMLInputElement

  const file = input.files?.[0] ?? null

  selectedFile.value = file
  progress.value = 0

  if (file) {
    uploadMutation.mutate(file)
  }

  // 允许重复选择同一个文件。
  input.value = ''
}

function retryUpload(): void {
  if (selectedFile.value) {
    uploadMutation.mutate(selectedFile.value)
  }
}

function requestCreateKnowledgeBase(): void {
  emit('request-create')
}

/**
 * 索引失败时用同一份文档版本重新入队，
 * 幂等键每次重试都重新生成。
 */
function retryIndexing(row: DocumentRow): void {
  if (!row.versionId) {
    return
  }

  reindexMutation.mutate({
    documentId: row.id,
    documentVersionId: row.versionId,
  })
}

watch(open, (value) => {
  if (value) {
    return
  }

  // 关闭弹窗时清理本次上传的临时状态。
  selectedFile.value = null
  progress.value = 0
  uploadMutation.reset()
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>上传文档</DialogTitle>
        <DialogDescription>
          文档上传后由后台异步解析并建立索引，无需离开当前会话页面。
        </DialogDescription>
      </DialogHeader>

      <Alert v-if="!tenantId" variant="warning">
        <AlertDescription>请先登录并选择组织。</AlertDescription>
      </Alert>

      <Alert v-else-if="knowledgeBasesErrorMessage" variant="destructive">
        <AlertDescription>{{ knowledgeBasesErrorMessage }}</AlertDescription>
      </Alert>

      <Skeleton v-else-if="knowledgeBasesQuery.isPending.value" class="h-9 w-full" />

      <!-- 没有任何可写入知识库：区分「还没有知识库」和「只有只读权限」。 -->
      <template v-else-if="knowledgeBases.length === 0">
        <template v-if="scope?.canManageKnowledgeBases">
          <Alert variant="info">
            <AlertDescription>
              当前组织还没有知识库，先创建一个再上传文档。
            </AlertDescription>
          </Alert>

          <Button @click="requestCreateKnowledgeBase">
            <FilePlus2 class="size-4" />
            新建知识库
          </Button>
        </template>

        <Alert v-else variant="warning">
          <AlertDescription>
            你在当前组织下只有只读权限，没有可以上传文档的知识库。
          </AlertDescription>
        </Alert>
      </template>

      <template v-else>
        <div class="flex flex-col gap-2">
          <Label>目标知识库</Label>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="outline" class="w-full justify-between">
                <span class="truncate">
                  {{ selectedKnowledgeBase?.name ?? '请选择知识库' }}
                </span>
                <ChevronDown class="size-4 shrink-0 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" class="w-[var(--reka-dropdown-menu-trigger-width)]">
              <DropdownMenuItem
                v-for="knowledgeBase in knowledgeBases"
                :key="knowledgeBase.id"
                @select="selectKnowledgeBase(knowledgeBase.id)"
              >
                <Check
                  v-if="knowledgeBase.id === selectedKnowledgeBaseId"
                  class="size-4 shrink-0"
                />
                <span
                  class="truncate"
                  :class="knowledgeBase.id === selectedKnowledgeBaseId ? '' : 'pl-6'"
                >
                  {{ knowledgeBase.name }}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div class="flex items-center gap-3">
          <input
            ref="fileInput"
            type="file"
            class="hidden"
            accept=".pdf,.docx,.doc,.md,.txt,.markdown"
            @change="handleFileChange"
          />

          <Button :disabled="uploadMutation.isPending.value || !isScopeReady" @click="pickFile">
            <LoaderCircle v-if="uploadMutation.isPending.value" class="animate-spin" />
            <FileUp v-else class="size-4" />
            选择文件
          </Button>

          <span v-if="selectedFile" class="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {{ selectedFile.name }} · {{ formatFileSize(selectedFile.size) }}
          </span>
          <span v-else class="text-sm text-muted-foreground">支持 PDF / Word / Markdown / 文本</span>
        </div>

        <div v-if="uploadMutation.isPending.value || progress > 0" class="flex flex-col gap-1.5">
          <div class="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              class="h-full rounded-full bg-primary transition-all"
              :style="{ width: `${progress}%` }"
            />
          </div>
          <span class="text-xs text-muted-foreground">上传进度 {{ progress }}%</span>
        </div>

        <Alert v-if="uploadErrorMessage" variant="destructive">
          <AlertDescription class="flex items-center justify-between gap-3">
            <span>{{ uploadErrorMessage }}</span>
            <Button
              variant="outline"
              size="sm"
              :disabled="uploadMutation.isPending.value"
              @click="retryUpload"
            >
              <RefreshCw class="size-3.5" />
              重试
            </Button>
          </AlertDescription>
        </Alert>

        <Alert v-else-if="uploadResultText" variant="info">
          <AlertDescription>{{ uploadResultText }}</AlertDescription>
        </Alert>

        <Separator />

        <div class="flex flex-col gap-3">
          <span class="text-sm font-medium">知识库文档</span>

          <div v-if="documentsQuery.isPending.value" class="flex flex-col gap-2">
            <Skeleton v-for="index in 3" :key="index" class="h-12 w-full" />
          </div>

          <p v-else-if="documentRows.length === 0" class="text-sm text-muted-foreground">
            该知识库还没有文档。
          </p>

          <div v-else class="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
            <div
              v-for="row in documentRows"
              :key="row.id"
              class="flex items-center gap-3 rounded-lg border p-3"
            >
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{{ row.name }}</p>
                <p class="mt-0.5 truncate text-xs text-muted-foreground">{{ row.versionLabel }}</p>
              </div>

              <Badge v-if="row.jobStatus" :variant="indexingJobVariant(row.jobStatus)">
                {{ indexingJobLabel(row.jobStatus) }}
              </Badge>
              <Badge v-else variant="outline">未索引</Badge>

              <Button
                v-if="row.jobStatus === 'FAILED'"
                variant="outline"
                size="sm"
                :disabled="reindexMutation.isPending.value"
                @click="retryIndexing(row)"
              >
                <RefreshCw class="size-3.5" />
                重新索引
              </Button>
            </div>
          </div>
        </div>
      </template>
    </DialogContent>
  </Dialog>
</template>
