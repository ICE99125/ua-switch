<script setup lang="ts">
import { computed } from 'vue';
import { Check, ChevronDown } from '@lucide/vue';
import { motion } from 'motion-v';
import { SelectRoot, SelectTrigger, SelectPortal, SelectContent, SelectViewport, SelectItem, SelectItemText, SelectItemIndicator, SelectIcon } from 'reka-ui';

import ListHighlight from '@/components/ui/list-highlight.vue';

const MotionDiv = motion.div;

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    options: { value: string; label: string }[];
    placeholder?: string;
    class?: string;
    id?: string;
  }>(),
  { placeholder: 'Select…', class: '' },
);

defineEmits<{ 'update:modelValue': [value: string] }>();

// The trigger paints its own label from the model: SelectValue reads the
// mounted item's text, which is gone once the list closes.
const label = computed(() => props.options.find((option) => option.value === props.modelValue)?.label ?? '');
</script>

<template>
  <SelectRoot :model-value="props.modelValue" @update:model-value="$emit('update:modelValue', $event as string)">
    <SelectTrigger
      data-slot="select-trigger"
      :id="props.id"
      :class="[
        'group flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs outline-none transition-[color,box-shadow] data-[state=open]:border-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:truncate',
        props.class,
      ]"
    >
      <span :class="['min-w-0 truncate', label ? '' : 'text-muted-foreground']">{{ label || props.placeholder }}</span>
      <SelectIcon as-child>
        <ChevronDown class="size-4 shrink-0 opacity-60 transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </SelectIcon>
    </SelectTrigger>

    <SelectPortal>
      <SelectContent
        data-slot="select-content"
        position="popper"
        :side-offset="6"
        class="relative z-50 max-h-80 w-(--reka-select-trigger-width) min-w-(--reka-select-trigger-width) overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md"
      >
        <MotionDiv
          data-ua-select-anim
          :initial="{ opacity: 0, scale: 0.96, filter: 'blur(6px)' }"
          :animate="{ opacity: 1, scale: 1, filter: 'blur(0px)' }"
          :transition="{ type: 'spring', stiffness: 380, damping: 28, mass: 0.65 }"
          class="origin-top"
        >
          <SelectViewport class="relative p-1">
            <ListHighlight follow-attribute="data-highlighted" :active-selector="'[data-state=checked]'" :watch-key="props.modelValue ?? ''" />
            <SelectItem
              v-for="(option, index) in props.options"
              :key="option.value"
              :value="option.value"
              :style="{ animationDelay: `${index * 22}ms` }"
              class="relative z-10 flex w-full animate-[ua-row-in_.26s_cubic-bezier(.2,.9,.32,1.12)_backwards] cursor-pointer select-none items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-none"
            >
              <SelectItemText>{{ option.label }}</SelectItemText>
              <SelectItemIndicator class="absolute right-2 flex size-3.5 items-center justify-center">
                <Check class="size-3.5" />
              </SelectItemIndicator>
            </SelectItem>
          </SelectViewport>
        </MotionDiv>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
