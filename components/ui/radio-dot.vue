<script setup lang="ts">
const props = withDefaults(defineProps<{ checked?: boolean; class?: string }>(), {
  checked: false,
  class: '',
});
</script>

<template>
  <span
    data-slot="radio-group-item"
    :data-state="props.checked ? 'checked' : 'unchecked'"
    :class="[
      'inline-flex aspect-square size-4 shrink-0 items-center justify-center rounded-full border border-input shadow-xs outline-none transition-[color,box-shadow]',
      props.checked ? 'border-primary text-primary' : '',
      props.class,
    ]"
  >
    <span data-slot="radio-group-indicator" :class="['block size-2 rounded-full bg-primary transition-all duration-300 ease-spring', props.checked ? 'scale-100 opacity-100' : 'scale-0 opacity-0']" />
  </span>
</template>
