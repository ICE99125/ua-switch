<script setup lang="ts">
import { Label as LabelPrimitive } from 'reka-ui';

const props = withDefaults(defineProps<{ class?: string; for?: string }>(), { class: '' });
</script>

<template>
  <LabelPrimitive data-slot="label" :for="props.for" :class="['flex select-none items-center gap-2 text-sm font-medium leading-none', props.class]">
    <slot />
  </LabelPrimitive>
</template>
