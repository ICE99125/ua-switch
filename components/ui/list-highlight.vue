<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { animate } from 'motion-v';

/**
 * One sliding highlight painted behind the rows of a list (or several lists
 * that share a positioned wrapper). It follows the pointer and otherwise rests
 * on the row matching `activeSelector`; with `followAttribute` it mirrors the
 * row the list itself marks (e.g. reka-select's `data-highlighted`).
 */
const props = withDefaults(
  defineProps<{
    /** Selector(s, comma separated) for the row that should stay highlighted. */
    activeSelector?: string;
    /** Attribute whose presence marks the highlighted row (list-managed). */
    followAttribute?: string;
    /** Bump this when the list or the chosen row changes so the block re-measures. */
    watchKey?: string | number;
    class?: string;
  }>(),
  { activeSelector: '', followAttribute: '', watchKey: '', class: '' },
);

const host = ref<HTMLElement | null>(null);
const bar = ref<HTMLElement | null>(null);

let list: HTMLElement | null = null;
let hovered = false;
let visible = false;
let settle: ReturnType<typeof setTimeout> | undefined;
let observer: MutationObserver | null = null;

const glide = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.6 };

function rowOf(target: EventTarget | null): HTMLElement | null {
  const node = target as HTMLElement | null;
  const row = node?.closest?.('[data-row]');
  return row instanceof HTMLElement && list?.contains(row) ? row : null;
}

function activeRow(): HTMLElement | null {
  if (!props.activeSelector || !list) return null;
  return list.querySelector<HTMLElement>(props.activeSelector);
}

function markedRow(): HTMLElement | null {
  if (!props.followAttribute || !list) return null;
  return list.querySelector<HTMLElement>(`[${props.followAttribute}]`);
}

function place(row: HTMLElement | null, instant = false) {
  const el = bar.value;
  if (!el || !list) return;
  if (!row) {
    visible = false;
    animate(el, { opacity: 0 }, instant ? { duration: 0 } : glide);
    return;
  }
  // offsetTop/offsetHeight are layout units: unaffected by the list's
  // scale-in animation, so the block lands right the first time.
  const top = row.offsetTop;
  const height = row.offsetHeight;
  const still = instant || !visible;
  visible = true;
  animate(el, { top, height, opacity: 1 }, still ? { duration: 0 } : glide);
}

function onOver(event: PointerEvent) {
  const row = rowOf(event.target);
  if (!row) {
    // Pointer is over padding, a separator or the "+ New" action: fall back.
    hovered = false;
    place(activeRow());
    return;
  }
  hovered = true;
  place(row);
}

function onOut(event: PointerEvent) {
  const to = event.relatedTarget as HTMLElement | null;
  if (to && list?.contains(to)) return;
  hovered = false;
  place(activeRow());
}

function refresh() {
  if (props.followAttribute) {
    place(markedRow() ?? activeRow());
    return;
  }
  place(hovered ? (list?.querySelector<HTMLElement>('[data-row]:hover') ?? activeRow()) : activeRow());
}

onMounted(() => {
  list = host.value?.parentElement ?? null;
  if (!list) return;

  if (props.followAttribute) {
    observer = new MutationObserver(() => place(markedRow() ?? activeRow()));
    observer.observe(list, { subtree: true, attributes: true, attributeFilter: [props.followAttribute] });
  } else {
    list.addEventListener('pointerover', onOver);
    list.addEventListener('pointerout', onOut);
  }
  window.addEventListener('resize', refresh);
  // Rows fade/slide in on first paint, so measure once they have settled.
  settle = setTimeout(() => refresh(), 480);
});

onBeforeUnmount(() => {
  list?.removeEventListener('pointerover', onOver);
  list?.removeEventListener('pointerout', onOut);
  window.removeEventListener('resize', refresh);
  observer?.disconnect();
  if (settle) clearTimeout(settle);
});

watch(
  () => props.watchKey,
  () => {
    refresh();
    // The row may still be settling into place; re-measure once it has.
    if (settle) clearTimeout(settle);
    settle = setTimeout(() => refresh(), 450);
  },
);
</script>

<template>
  <span ref="host" class="hidden" />
  <span ref="bar" aria-hidden="true" :class="['pointer-events-none absolute inset-x-0 top-0 z-0 rounded-md bg-accent opacity-0', props.class]" />
</template>
