<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue?: string;
    placeholder?: string;
    rows?: number;
    id?: string;
    class?: string;
  }>(),
  { rows: 3, class: '' },
);

defineEmits<{ 'update:modelValue': [value: string] }>();
</script>

<template>
  <textarea
    data-slot="textarea"
    :id="props.id"
    :rows="props.rows"
    :value="props.modelValue"
    :placeholder="props.placeholder"
    :class="[
      'flex w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
      props.class,
    ]"
    @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  />
</template>
