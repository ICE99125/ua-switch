<script setup lang="ts">
import { computed } from 'vue';
import { motion } from 'motion-v';

const MotionSpan = motion.span;

const props = withDefaults(defineProps<{ modelValue?: string; options: { value: string; label: string }[]; class?: string }>(), { modelValue: '', class: '' });

defineEmits<{ 'update:modelValue': [value: string] }>();

const activeIndex = computed(() =>
  Math.max(
    0,
    props.options.findIndex((o) => o.value === props.modelValue),
  ),
);
</script>

<template>
  <div data-slot="segmented-control" role="radiogroup" :class="['relative flex h-12 w-full items-center rounded-md bg-muted p-1', props.class]">
    <MotionSpan
      aria-hidden
      :animate="{ x: activeIndex === 1 ? '100%' : '0%' }"
      :transition="{ type: 'spring', stiffness: 420, damping: 34, mass: 0.6 }"
      class="pointer-events-none absolute inset-y-1.5 left-1 z-0 w-[calc(50%-0.25rem)] rounded-lg bg-background shadow-sm"
    />
    <button
      v-for="option in props.options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="props.modelValue === option.value"
      :class="[
        'relative z-10 flex h-6 flex-1 items-center justify-center rounded-lg text-sm font-medium outline-none transition-colors duration-150',
        props.modelValue === option.value ? 'text-foreground' : 'text-muted-foreground',
      ]"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
