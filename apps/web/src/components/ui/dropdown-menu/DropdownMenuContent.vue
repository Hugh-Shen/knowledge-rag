<script setup lang="ts">
import { DropdownMenuContent, DropdownMenuPortal } from 'reka-ui'

import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    align?: 'start' | 'center' | 'end'
    side?: 'top' | 'right' | 'bottom' | 'left'
    sideOffset?: number
    class?: string
  }>(),
  {
    align: 'center',
    side: 'bottom',
    sideOffset: 4,
    class: undefined,
  },
)

const emits = defineEmits<{
  (event: 'closeAutoFocus', payload: Event): void
}>()
</script>

<template>
  <DropdownMenuPortal>
    <DropdownMenuContent
      :align="props.align"
      :side="props.side"
      :side-offset="props.sideOffset"
      :class="
        cn(
          'z-50 min-w-[10rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
          props.class,
        )
      "
      @close-auto-focus="emits('closeAutoFocus', $event)"
    >
      <slot />
    </DropdownMenuContent>
  </DropdownMenuPortal>
</template>
