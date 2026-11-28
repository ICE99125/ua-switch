<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(defineProps<{ variant?: 'default' | 'secondary' | 'outline' | 'muted' | 'success'; class?: string }>(), { variant: 'default', class: '' });

const variantClass = computed(() => {
  switch (props.variant) {
    case 'secondary':
      return 'border-transparent bg-secondary text-secondary-foreground';
    case 'outline':
      return 'border-border text-foreground';
    case 'muted':
      return 'border-transparent bg-muted text-muted-foreground';
    case 'success':
      return 'border-transparent bg-emerald-600 text-white';
    default:
      return 'border-transparent bg-primary text-primary-foreground';
  }
});
</script>

<template>
  <span
    data-slot="badge"
    :class="['inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium [&>svg]:size-3', variantClass, props.class]"
  >
    <slot />
  </span>
</template>
