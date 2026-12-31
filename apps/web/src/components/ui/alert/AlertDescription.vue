<script setup lang="ts">
import { cn } from '@/lib/utils'

const props = defineProps<{
  class?: string
}>()
</script>

<template>
  <div :class="cn('col-start-2 grid justify-items-start gap-1 text-sm opacity-90', props.class)">
    <slot />
  </div>
</template>
