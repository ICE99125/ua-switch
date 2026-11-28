<script setup lang="ts">
import { Info } from '@lucide/vue';
import { TooltipProvider, TooltipRoot, TooltipTrigger, TooltipPortal, TooltipContent, TooltipArrow } from '@animate-ui/vue/primitives/reka-ui/tooltip';

const props = withDefaults(defineProps<{ text: string; side?: 'top' | 'right' | 'bottom' | 'left'; class?: string }>(), {
  side: 'right',
  class: '',
});
</script>

<template>
  <TooltipProvider :delay-duration="120">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <button
          type="button"
          :aria-label="props.text"
          :class="[
            'inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:text-foreground',
            props.class,
          ]"
        >
          <slot><Info class="size-3.5" /></slot>
        </button>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent
          :side="props.side"
          :side-offset="8"
          :transition="{ type: 'spring', stiffness: 360, damping: 26, mass: 0.7 }"
          :exit-transition="{ duration: 0.14, ease: 'easeOut' }"
          class="z-50 max-w-85 rounded-md bg-primary px-3 py-1.5 text-xs leading-relaxed whitespace-nowrap text-primary-foreground shadow-lg"
        >
          {{ props.text }}
          <TooltipArrow class="fill-primary" />
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
