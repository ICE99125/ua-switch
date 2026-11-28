<script setup lang="ts">
import { ToastPortal, ToastProvider, ToastViewport, type ToastManager } from '@animate-ui/vue/primitives/reka-ui/toast';

import ToastList from './toast-list.vue';

const props = withDefaults(
  defineProps<{
    toastManager: ToastManager;
    duration?: number;
    /** Extra classes for the viewport (position / max width). */
    viewportClass?: string;
    /** Tighter card for narrow surfaces such as the popup. */
    compact?: boolean;
  }>(),
  {
    duration: 2000,
    viewportClass: 'bottom-8 max-w-[340px]',
    compact: false,
  },
);
</script>

<template>
  <ToastProvider :toast-manager="props.toastManager" :duration="props.duration">
    <slot />
    <ToastPortal>
      <ToastViewport :class="['fixed left-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 outline-none', props.viewportClass]">
        <ToastList :compact="props.compact" />
      </ToastViewport>
    </ToastPortal>
  </ToastProvider>
</template>
