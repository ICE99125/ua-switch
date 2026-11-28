<script setup lang="ts">
import { computed } from 'vue';
import { RippleButton, RippleButtonRipples } from '@animate-ui/vue/primitives/buttons/ripple';

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
    size?: 'default' | 'sm' | 'lg' | 'icon' | 'icon-sm';
    class?: string;
  }>(),
  { variant: 'default', size: 'default', class: '' },
);

const variantClass = computed(() => {
  switch (props.variant) {
    case 'destructive':
      return 'bg-destructive text-white shadow-xs hover:bg-destructive/90';
    case 'outline':
      return 'border bg-background shadow-xs hover:bg-accent hover:text-accent-foreground';
    case 'secondary':
      return 'bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80';
    case 'ghost':
      return 'hover:bg-accent hover:text-accent-foreground';
    case 'link':
      return 'text-primary underline-offset-4 hover:underline';
    default:
      return 'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90';
  }
});

const sizeClass = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5';
    case 'lg':
      return 'h-10 rounded-md px-6 has-[>svg]:px-4';
    case 'icon':
      return 'size-9';
    case 'icon-sm':
      return 'size-8';
    default:
      return 'h-9 px-4 py-2 has-[>svg]:px-3';
  }
});

// Solid buttons ripple in light, soft ones in a faint dark wash.
const rippleColor = computed(() => (props.variant === 'default' || props.variant === 'destructive' ? 'oklch(1 0 0 / 0.45)' : 'oklch(0 0 0 / 0.18)'));
</script>

<template>
  <RippleButton
    data-slot="button"
    :tap-scale="0.97"
    :class="[
      'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium outline-none transition-[background-color,border-color,color,box-shadow] duration-200 disabled:pointer-events-none disabled:opacity-50 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
      variantClass,
      sizeClass,
      props.class,
    ]"
  >
    <slot />
    <RippleButtonRipples v-if="variant !== 'link'" :color="rippleColor" />
  </RippleButton>
</template>
