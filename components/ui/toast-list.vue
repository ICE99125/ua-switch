<script setup lang="ts">
import { computed } from 'vue';
import { CircleCheck, CircleX, Info, TriangleAlert, X } from '@lucide/vue';
import { ToastClose, ToastContent, ToastDescription, ToastRoot, ToastTitle, useToastManager } from '@animate-ui/vue/primitives/reka-ui/toast';

const props = withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });

const { toasts } = useToastManager();

type Status = 'success' | 'error' | 'warning' | 'info';

const icons = { success: CircleCheck, error: CircleX, warning: TriangleAlert, info: Info };
const tints: Record<Status, string> = {
  success: 'text-emerald-600',
  error: 'text-rose-600',
  warning: 'text-amber-500',
  info: 'text-sky-600',
};

/** animate-ui stores the status we pass to toast.add() on the toast object. */
function statusOf(toast: unknown): Status {
  const value = (toast as { status?: Status }).status;
  return value && value in icons ? value : 'info';
}

const rootClass = computed(() =>
  props.compact
    ? 'group pointer-events-auto absolute inset-x-0 bottom-0 flex w-full items-center gap-2 overflow-hidden rounded-md border bg-popover py-1.5 pr-7 pl-2.5 text-xs shadow-md'
    : 'group pointer-events-auto absolute inset-x-0 bottom-0 flex w-full items-center gap-2.5 overflow-hidden rounded-lg border bg-popover py-2.5 pr-8 pl-3 text-[13px] shadow-lg',
);
const iconClass = computed(() => (props.compact ? 'size-3.5' : 'size-4'));
const closeClass = computed(() =>
  props.compact
    ? 'absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-muted-foreground opacity-60 transition-[background-color,opacity] duration-150 hover:bg-accent hover:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none'
    : 'absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-muted-foreground opacity-60 transition-[background-color,opacity] duration-150 hover:bg-accent hover:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none',
);
</script>

<template>
  <ToastRoot v-for="toast in toasts" :key="toast.id" :toast="toast" :class="rootClass">
    <ToastContent class="flex w-full min-w-0 items-center gap-2">
      <span data-slot="toast-icon" :class="['shrink-0', tints[statusOf(toast)]]">
        <component :is="icons[statusOf(toast)]" :class="iconClass" />
      </span>
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <ToastTitle class="truncate leading-tight font-medium" />
        <ToastDescription class="truncate text-[11px] leading-tight text-muted-foreground" />
      </div>
    </ToastContent>

    <ToastClose aria-label="Close" :class="closeClass">
      <X class="size-3" />
    </ToastClose>
  </ToastRoot>
</template>
