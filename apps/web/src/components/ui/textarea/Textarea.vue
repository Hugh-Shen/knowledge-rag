<script setup lang="ts">
import { cn } from '@/lib/utils'

const model = defineModel<string>()

const props = defineProps<{
  class?: string
}>()
</script>

<template>
  <textarea
    v-model="model"
    :class="
      cn(
        'field-sizing-content flex min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
        props.class,
      )
    "
  />
</template>
