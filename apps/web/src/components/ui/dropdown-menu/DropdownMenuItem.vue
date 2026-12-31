<script setup lang="ts">
import { DropdownMenuItem } from 'reka-ui'

import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    disabled?: boolean
    variant?: 'default' | 'destructive'
    class?: string
  }>(),
  {
    disabled: false,
    variant: 'default',
    class: undefined,
  },
)

const emits = defineEmits<{
  (event: 'select', payload: Event): void
}>()
</script>

<template>
  <DropdownMenuItem
    :disabled="props.disabled"
    :class="
      cn(
        'relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground',
        props.variant === 'destructive' && 'text-destructive data-[highlighted]:bg-destructive/10',
        props.class,
      )
    "
    @select="emits('select', $event)"
  >
    <slot />
  </DropdownMenuItem>
</template>
