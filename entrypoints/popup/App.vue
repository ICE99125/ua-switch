<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import { browser } from 'wxt/browser';
import { Check, PowerOff, X, Plus, RefreshCw, Settings as SettingsIcon } from '@lucide/vue';
import { motion } from 'motion-v';

import { loadSettings, saveSettings, watchSettings } from '@/lib/store';
import { DEFAULT_SETTINGS, PRESETS, QUICK_PRESETS, activeProfile, presetActiveId, profileFromPreset, resolveFor, type Preset, type Settings } from '@/lib/ua';

import Badge from '@/components/ui/badge.vue';
import Button from '@/components/ui/button.vue';
import Card from '@/components/ui/card.vue';
import RadioDot from '@/components/ui/radio-dot.vue';
import Switch from '@/components/ui/switch.vue';
import { createToastManager } from '@animate-ui/vue/primitives/reka-ui/toast';

// Toast / tooltip 不在首屏关键路径上，按需加载；组件实现与动画参数不变
const InfoTooltip = defineAsyncComponent(() => import('@/components/ui/tooltip.vue'));
const Toaster = defineAsyncComponent(() => import('@/components/ui/toaster.vue'));

const MotionDiv = motion.div;
const MotionButton = motion.button;

const settings = ref<Settings>({ ...DEFAULT_SETTINGS });
const host = ref('');
const tabId = ref<number | null>(null);
const toast = createToastManager();

const active = computed(() => activeProfile(settings.value));
// Without a real page URL there is nothing to spoof here.
const effective = computed(() => (host.value ? resolveFor(settings.value, host.value) : null));
const statusHint = computed(() => (!settings.value.enabled ? 'Spoofing is off' : host.value ? 'Outside this profile scope' : 'No website URL on this page'));

onMounted(async () => {
  settings.value = await loadSettings();
  try {
    const [current] = await browser.tabs.query({ active: true, currentWindow: true });
    tabId.value = current?.id ?? null;
    const url = current?.url ? new URL(current.url) : null;
    const httpish = url && (url.protocol === 'http:' || url.protocol === 'https:');
    host.value = httpish ? url!.hostname : '';
  } catch {
    /* restricted pages have no url */
  }

  // The popup can stay open while the options page edits profiles.
  watchSettings((next) => {
    settings.value = next;
  });
});

function notify(message: string, status: 'success' | 'error' | 'warning' | 'info' = 'success') {
  toast.add({ title: message, status });
}

async function persist(next: Settings) {
  settings.value = next;
  await saveSettings(next);
}

function toggle(checked: boolean) {
  persist({ ...settings.value, enabled: checked });
}

function activatePreset(preset: Preset) {
  persist({ ...settings.value, activeId: presetActiveId(preset.id) });
  notify(`Switched to ${preset.name}`);
}

function activate(id: string) {
  const profile = settings.value.profiles.find((p) => p.id === id);
  persist({ ...settings.value, activeId: id });
  notify(`Switched to ${profile?.name ?? 'profile'}`);
}

function scopeLabel(profile?: { include: string[] }) {
  if (!profile?.include.length) return 'All sites';
  return profile.include.length === 1 ? profile.include[0]! : `${profile.include[0]} +${profile.include.length - 1}`;
}

function reloadTab() {
  if (tabId.value != null) browser.tabs.reload(tabId.value);
}

function openOptions() {
  browser.runtime.openOptionsPage();
  window.close();
}

async function createProfile() {
  const count = settings.value.profiles.length + 1;
  const profile = profileFromPreset(PRESETS[0]!, { name: `Profile ${count}` });
  // Same as the options page: a freshly created profile becomes the active one.
  await persist({
    ...settings.value,
    activeId: profile.id,
    profiles: [...settings.value.profiles, profile],
  });
  // Stay in the popup: the new row shows up marked Active, and the toast says
  // which profile was created. Renaming / narrowing the scope is what Manage is for.
  notify(`Created ${profile.name}`);
}

const panelTransition = { type: 'spring', stiffness: 340, damping: 26, mass: 0.7 };
const rowTransition = (index: number) => ({
  type: 'spring',
  stiffness: 340,
  damping: 26,
  mass: 0.7,
  delay: index * 0.026,
});
</script>

<template>
  <Toaster :toast-manager="toast" compact viewport-class="bottom-3 max-w-[300px]">
    <div class="flex flex-col gap-2.5 p-3">
      <header class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <img src="/icon/96.png" alt="" class="size-7 rounded-md" />
          <span class="text-sm font-semibold">UA Switch</span>
        </div>
        <div class="flex items-center gap-1">
          <Button size="icon-sm" variant="ghost" title="Reload this page" :disabled="tabId == null" class="text-muted-foreground" @click="reloadTab">
            <RefreshCw />
          </Button>
          <Switch :model-value="settings.enabled" aria-label="Enabled" @update:model-value="toggle" />
        </div>
      </header>

      <MotionDiv :initial="{ opacity: 0, y: 10, filter: 'blur(6px)', scale: 0.97 }" :animate="{ opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }" :transition="panelTransition">
        <Card class="gap-0 py-3 shadow-xs">
          <div class="flex flex-col gap-2 px-3">
            <div class="flex items-center justify-between gap-2">
              <span class="truncate text-sm font-medium">{{ active?.name ?? 'No profile' }}</span>
              <Badge v-if="effective" variant="default" class="shrink-0 border-[#0066FF]! bg-[#0066FF]! text-white!">
                {{ effective.depth === 'full' ? 'Full spoof' : 'Headers only' }}
              </Badge>
              <InfoTooltip v-else :text="statusHint" side="bottom">
                <PowerOff class="size-4" />
              </InfoTooltip>
            </div>
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="truncate" :class="effective ? 'text-sky-600' : 'text-muted-foreground'">
                {{ effective ? scopeLabel(active ?? undefined) : !host ? 'This page has no website' : settings.enabled ? 'Out of scope here' : 'Disabled' }}
              </span>
              <span v-if="host" class="max-w-37.5 truncate font-mono text-muted-foreground">{{ host }}</span>
            </div>
            <div class="flex items-center gap-3 text-xs">
              <span :class="['flex items-center gap-1', effective ? 'text-emerald-600' : 'text-muted-foreground']">
                <Check v-if="effective" class="size-3" />
                <X v-else class="size-3" />
                Headers
              </span>
              <span :class="['flex items-center gap-1', effective?.depth === 'full' ? 'text-emerald-600' : 'text-muted-foreground']">
                <Check v-if="effective?.depth === 'full'" class="size-3" />
                <X v-else class="size-3" />
                In-page
              </span>
            </div>
          </div>
        </Card>
      </MotionDiv>

      <div class="flex flex-col gap-1">
        <span class="px-1 text-xs font-medium text-muted-foreground">Presets</span>
        <div class="no-scrollbar overflow-y-auto rounded-md border p-1">
          <MotionButton
            v-for="(preset, index) in QUICK_PRESETS"
            :key="preset.id"
            type="button"
            :initial="{ opacity: 0, y: 6, filter: 'blur(6px)' }"
            :animate="{ opacity: 1, y: 0, filter: 'blur(0px)' }"
            :transition="rowTransition(index)"
            class="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-left"
            @click="activatePreset(preset)"
          >
            <RadioDot :checked="settings.activeId === presetActiveId(preset.id)" />
            <span class="min-w-0 flex-1 truncate text-sm mx-1">{{ preset.name }}</span>
            <span class="text-xs text-muted-foreground">{{ preset.badge }}</span>
          </MotionButton>
        </div>
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between px-1">
          <span class="text-xs font-medium text-muted-foreground">Custom</span>
          <span class="text-xs text-muted-foreground">{{ settings.profiles.length }}</span>
        </div>
        <div class="no-scrollbar max-h-39 overflow-y-auto rounded-md border p-1">
          <p v-if="settings.profiles.length === 0" class="px-3 py-3 text-center text-xs text-muted-foreground">No custom profiles yet</p>
          <MotionButton
            v-for="(profile, index) in settings.profiles"
            :key="profile.id"
            type="button"
            :initial="{ opacity: 0, y: 6, filter: 'blur(6px)' }"
            :animate="{ opacity: 1, y: 0, filter: 'blur(0px)' }"
            :transition="rowTransition(QUICK_PRESETS.length + index)"
            class="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-left"
            @click="activate(profile.id)"
          >
            <RadioDot :checked="profile.id === settings.activeId" />
            <span class="min-w-0 flex-1 ml-1">
              <span class="block truncate text-sm mb-2">{{ profile.name }}</span>
              <span class="block truncate text-xs text-muted-foreground"> {{ profile.depth === 'full' ? 'Full spoof' : 'Headers only' }} · {{ scopeLabel(profile) }} </span>
            </span>
          </MotionButton>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" @click="createProfile"> <Plus /> New </Button>
        <Button variant="outline" size="sm" @click="openOptions"> <SettingsIcon /> Manage </Button>
      </div>

      <p class="text-center text-xs text-muted-foreground">Reload the page to apply</p>
    </div>
  </Toaster>
</template>
