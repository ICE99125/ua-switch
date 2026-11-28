<script setup lang="ts">
import { Separator as SeparatorPrimitive } from 'reka-ui';

const props = withDefaults(defineProps<{ class?: string; orientation?: 'horizontal' | 'vertical'; decorative?: boolean }>(), { class: '', orientation: 'horizontal', decorative: true });
</script>

<template>
  <SeparatorPrimitive
    data-slot="separator"
    :orientation="props.orientation"
    :decorative="props.decorative"
    :class="['shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px', props.class]"
  />
</template>
