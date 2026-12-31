<script setup lang="ts">
import { DropdownMenuTrigger } from 'reka-ui'

const props = withDefaults(
  defineProps<{
    asChild?: boolean
    class?: string
  }>(),
  {
    asChild: true,
    class: undefined,
  },
)
</script>

<template>
  <DropdownMenuTrigger :as-child="props.asChild" :class="props.class">
    <slot />
  </DropdownMenuTrigger>
</template>
