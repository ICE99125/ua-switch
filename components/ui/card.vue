<script setup lang="ts">
defineProps<{ class?: string }>();
</script>

<template>
  <div data-slot="card" :class="['flex flex-col rounded-xl border bg-card text-card-foreground shadow-xs', $props.class]">
    <slot />
  </div>
</template>
