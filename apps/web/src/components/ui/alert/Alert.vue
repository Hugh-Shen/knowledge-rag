<script setup lang="ts">
import type { VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'
import { alertVariants } from './variants'

type AlertVariants = VariantProps<typeof alertVariants>

const props = withDefaults(
  defineProps<{
    variant?: AlertVariants['variant']
    class?: string
  }>(),
  {
    variant: 'default',
    class: undefined,
  },
)
</script>

<template>
  <div role="alert" :class="cn(alertVariants({ variant: props.variant }), props.class)">
    <slot />
  </div>
</template>
