<script setup lang="ts">
import { DialogTrigger } from 'reka-ui'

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
  <DialogTrigger :as-child="props.asChild" :class="props.class">
    <slot />
  </DialogTrigger>
</template>
