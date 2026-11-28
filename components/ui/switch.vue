<script setup lang="ts">
import { SwitchRoot, SwitchThumb } from '@animate-ui/vue/primitives/reka-ui/switch';

const props = withDefaults(
  defineProps<{
    modelValue?: boolean;
    class?: string;
    disabled?: boolean;
    id?: string;
    'aria-label'?: string;
  }>(),
  { modelValue: false, class: '', disabled: false },
);

defineEmits<{ 'update:modelValue': [value: boolean] }>();
</script>

<template>
  <SwitchRoot
    data-slot="switch"
    :model-value="props.modelValue"
    :disabled="props.disabled"
    :id="props.id"
    :aria-label="props['aria-label']"
    :class="[
      'inline-flex h-[1.15rem] w-8 shrink-0 items-center rounded-full border border-transparent outline-none transition-all duration-200 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
      props.class,
    ]"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <SwitchThumb
      data-slot="switch-thumb"
      :transition="{ type: 'spring', stiffness: 500, damping: 30 }"
      class="pointer-events-none block size-4 rounded-full bg-background shadow-sm ring-0 data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0"
    />
  </SwitchRoot>
</template>
