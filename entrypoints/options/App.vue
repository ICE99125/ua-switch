<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Check, Copy, Download, Plus, Upload, X } from '@lucide/vue';
import { motion } from 'motion-v';
import { loadSettings, saveSettings, watchSettings } from '@/lib/store';
import {
  DEFAULT_SETTINGS,
  PRESETS,
  DEFAULT_PROFILE,
  newId,
  normalizeSettings,
  presetActiveId,
  presetFromActiveId,
  presetFor,
  presetName,
  profileFromPreset,
  type Profile,
  type Preset,
  type Settings,
} from '@/lib/ua';

import Badge from '@/components/ui/badge.vue';
import Button from '@/components/ui/button.vue';
import Card from '@/components/ui/card.vue';
import Input from '@/components/ui/input.vue';
import Label from '@/components/ui/label.vue';
import RadioDot from '@/components/ui/radio-dot.vue';
import SegmentedControl from '@/components/ui/segmented-control.vue';
import Select from '@/components/ui/select.vue';
import Separator from '@/components/ui/separator.vue';
import Switch from '@/components/ui/switch.vue';
import Textarea from '@/components/ui/textarea.vue';
import InfoTooltip from '@/components/ui/tooltip.vue';
import Toaster from '@/components/ui/toaster.vue';
import { createToastManager } from '@animate-ui/vue/primitives/reka-ui/toast';

const MotionDiv = motion.div;
const MotionButton = motion.button;

const clone = (profile: Profile): Profile => ({
  ...profile,
  include: [...profile.include],
  exclude: [...profile.exclude],
});

const settings = ref<Settings>({ ...DEFAULT_SETTINGS });
const selectedId = ref('');
const draft = ref<Profile>(clone(DEFAULT_PROFILE));
const customPick = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const toast = createToastManager();

const selected = computed(() => settings.value.profiles.find((p) => p.id === selectedId.value));
const dirty = computed(() => !!selected.value && JSON.stringify({ ...selected.value, id: '' }) !== JSON.stringify({ ...draft.value, id: '' }));

const activePreset = computed(() => presetFromActiveId(settings.value.activeId));

const presetOptions = computed(() => [{ value: 'custom', label: 'Custom' }, ...PRESETS.map((preset) => ({ value: preset.id, label: preset.name }))]);

const presetValue = computed(() => (customPick.value ? 'custom' : (presetFor(draft.value.ua)?.id ?? 'custom')));

/** Track which profile the active slot pointed at last time, so external switches can be detected. */
let seenActiveId = '';

/**
 * Point the editor at whatever is active: a built-in preset is read-only (empty
 * selection), a custom profile gets its editable copy.
 */
function seatEditor(current: Settings) {
  customPick.value = false;
  const preset = presetFromActiveId(current.activeId);
  if (preset) {
    selectedId.value = '';
    return;
  }
  const profile = current.profiles.find((p) => p.id === current.activeId);
  if (profile) {
    selectedId.value = profile.id;
    draft.value = clone(profile);
    return;
  }
  // Active slot points at nothing (fresh install / deleted profile): empty state.
  selectedId.value = '';
}

onMounted(async () => {
  const loaded = await loadSettings();
  settings.value = loaded;
  seenActiveId = loaded.activeId;
  seatEditor(loaded);

  // Keep in step with the popup / other tabs: the active slot changing elsewhere
  // must also move the editor, otherwise the right pane shows a stale profile.
  watchSettings((next) => {
    settings.value = next;
    const activeChanged = next.activeId !== seenActiveId;
    seenActiveId = next.activeId;

    // The profile being edited is gone (deleted here or in another tab): re-seat.
    if (selectedId.value && !next.profiles.some((p) => p.id === selectedId.value)) {
      seatEditor(next);
      return;
    }
    // Follow external switches, but never throw away unsaved edits in the pane.
    if (activeChanged && !dirty.value) seatEditor(next);
  });
});

function notify(message: string, status: 'success' | 'error' | 'warning' | 'info' = 'success') {
  toast.add({ title: message, status });
}

async function persist(next: Settings) {
  settings.value = next;
  await saveSettings(next);
}

function patch(value: Partial<Profile>) {
  draft.value = { ...draft.value, ...value };
}

/** Save the draft; refuses when name or UA is empty. */
async function commit(silent = false): Promise<boolean> {
  const d = draft.value;
  if (!d.name.trim() || !d.ua.trim()) {
    // Even the silent path must speak up: a switch that cannot save would
    // otherwise look like a dead click.
    notify('Name and UA are required', 'error');
    return false;
  }
  const next = settings.value.profiles.map((p) => (p.id === d.id ? { ...d, name: d.name.trim(), ua: d.ua.trim() } : p));
  await persist({ ...settings.value, profiles: next });
  if (!silent) notify(`Saved ${d.name.trim()}`);
  return true;
}

async function selectProfile(profile: Profile) {
  if (profile.id === selectedId.value) return;
  // Leaving a dirty editor auto-saves it; say so, otherwise the "Unsaved" mark
  // just disappears with no trace of what happened to the edits.
  const savedName = dirty.value ? draft.value.name.trim() : '';
  if (dirty.value) {
    const ok = await commit(true);
    if (!ok) return;
  }
  selectedId.value = profile.id;
  draft.value = clone(settings.value.profiles.find((p) => p.id === profile.id) ?? profile);
  customPick.value = false;
  // Picking a row is a switch: it becomes the active profile right away.
  if (settings.value.activeId !== profile.id) {
    await persist({ ...settings.value, activeId: profile.id });
    notify(`Switched to ${profile.name}${savedName ? ` · saved ${savedName}` : ''}`);
  } else if (savedName) {
    notify(`Saved ${savedName}`);
  }
}

async function createProfile() {
  const base = activePreset.value ?? PRESETS[0]!;
  const profile = profileFromPreset(base, { name: `Profile ${settings.value.profiles.length + 1}` });
  await persist({
    ...settings.value,
    activeId: profile.id,
    profiles: [...settings.value.profiles, profile],
  });
  selectedId.value = profile.id;
  draft.value = clone(profile);
  customPick.value = false;
  notify(`Created ${profile.name}`);
}

/** Presets are read-only records: picking one only changes what is active. */
async function activatePreset(preset: Preset) {
  // Same rule as row switching: an auto-saved draft is mentioned in the toast.
  const savedName = dirty.value ? draft.value.name.trim() : '';
  if (dirty.value) {
    const ok = await commit(true);
    if (!ok) return;
  }
  selectedId.value = '';
  await persist({ ...settings.value, activeId: presetActiveId(preset.id) });
  notify(`Switched to ${preset.name}${savedName ? ` · saved ${savedName}` : ''}`);
}

async function duplicate() {
  const source = draft.value;
  const copy: Profile = { ...clone(source), id: newId(), name: `${source.name} copy` };
  await persist({ ...settings.value, profiles: [...settings.value.profiles, copy] });
  selectedId.value = copy.id;
  draft.value = clone(copy);
  customPick.value = false;
  notify(`Created ${copy.name}`);
}

async function remove() {
  const removedId = draft.value.id;
  const removedName = draft.value.name.trim() || 'profile';
  const rest = settings.value.profiles.filter((p) => p.id !== removedId);
  const activeId = settings.value.activeId === removedId ? (rest[0]?.id ?? presetActiveId('chrome-win')) : settings.value.activeId;
  await persist({ ...settings.value, profiles: rest, activeId });
  seatEditor(settings.value);
  notify(`Deleted ${removedName}`);
}

async function onPresetChange(id: string) {
  if (id === 'custom') {
    customPick.value = true;
    // Custom means "type your own": clear the box instead of keeping a preset UA.
    if (presetFor(draft.value.ua)) patch({ ua: '' });
    return;
  }
  customPick.value = false;
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return;
  patch({ ua: preset.ua });
  // A preset pick is a whole-profile choice, so persist it right away instead
  // of waiting for Save — that is what people expect when the value disappears.
  const saved = await commit(true);
  if (saved) notify(`Saved ${draft.value.name.trim()}`);
}

function exportSettings() {
  const payload = JSON.stringify({ app: 'ua-switch', version: 2, settings: settings.value }, null, 2);
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'ua-switch.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(`Exported ${settings.value.profiles.length} profiles`);
}

async function importSettings(file: File) {
  try {
    const data = JSON.parse(await file.text());
    const raw = data?.settings ?? data;
    const next = normalizeSettings(raw);
    if (!next.profiles.length) throw new Error('unrecognized');
    await persist(next);
    const first = next.profiles.find((p) => p.id === next.activeId) ?? next.profiles[0];
    if (first) {
      selectedId.value = first.id;
      draft.value = clone(first);
    }
    notify(`Imported ${next.profiles.length} profiles`);
  } catch {
    notify('Invalid file format', 'error');
  }
}

function onFileChange(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (file) importSettings(file);
  input.value = '';
}

const scopeOf = (profile: Profile) => {
  if (profile.exclude.length) return `Excludes ${profile.exclude.length} domains`;
  if (!profile.include.length) return 'All sites';
  return profile.include.length === 1 ? profile.include[0]! : `${profile.include[0]} +${profile.include.length - 1}`;
};

const spring = { type: 'spring', stiffness: 340, damping: 26, mass: 0.7 };
</script>

<template>
  <Toaster :toast-manager="toast">
    <div class="mx-auto flex w-full max-w-250 flex-col gap-5 p-6">
      <header class="flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <img src="/icon/128.png" alt="" class="size-13 rounded-lg" />
          <div class="flex flex-col gap-1">
            <h1 class="text-xl font-semibold tracking-tight">UA Switch</h1>
            <p class="text-sm text-muted-foreground">Named profiles · per-site UA spoofing</p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <div class="mr-1 flex items-center gap-2">
            <span class="text-sm text-muted-foreground">Enabled</span>
            <Switch :model-value="settings.enabled" aria-label="Enabled" @update:model-value="(checked: boolean) => persist({ ...settings, enabled: checked })" />
          </div>
          <Button variant="outline" size="sm" @click="exportSettings"> <Download /> Export </Button>
          <Button variant="outline" size="sm" @click="fileInput?.click()"> <Upload /> Import </Button>
          <input ref="fileInput" type="file" accept="application/json" class="hidden" @change="onFileChange" />
        </div>
      </header>

      <div class="grid items-start gap-5 md:grid-cols-[258px_1fr]">
        <div class="flex flex-col gap-4">
          <div class="flex flex-col gap-1">
            <span class="px-1 text-xs font-medium text-muted-foreground">Presets</span>
            <Card class="gap-0 py-1">
              <div class="flex flex-col px-1">
                <MotionButton
                  v-for="(preset, index) in PRESETS"
                  :key="preset.id"
                  type="button"
                  :initial="{ opacity: 0, y: 6, filter: 'blur(6px)' }"
                  :animate="{ opacity: 1, y: 0, filter: 'blur(0px)' }"
                  :transition="{ ...spring, delay: index * 0.02 }"
                  class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left"
                  @click="activatePreset(preset)"
                >
                  <RadioDot :checked="settings.activeId === presetActiveId(preset.id)" />
                  <span class="min-w-0 flex-1 truncate text-sm ml-1">{{ preset.name }}</span>
                  <span class="text-xs text-muted-foreground">{{ preset.badge }}</span>
                </MotionButton>
              </div>
            </Card>
          </div>

          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between px-1">
              <span class="text-xs font-medium text-muted-foreground">Custom</span>
              <span class="text-xs text-muted-foreground">{{ settings.profiles.length }}</span>
            </div>
            <Card class="gap-0 py-1">
              <div class="flex flex-col px-1">
                <p v-if="settings.profiles.length === 0" class="px-2 py-3 text-center text-xs text-muted-foreground">No profiles yet</p>
                <MotionButton
                  v-for="(profile, index) in settings.profiles"
                  :key="profile.id"
                  type="button"
                  :initial="{ opacity: 0, y: 6, filter: 'blur(6px)', scale: 0.98 }"
                  :animate="{ opacity: 1, y: 0, filter: 'blur(0px)', scale: 1 }"
                  :transition="{ ...spring, delay: index * 0.022 }"
                  class="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left"
                  @click="selectProfile(profile)"
                >
                  <RadioDot :checked="profile.id === settings.activeId" />
                  <span class="flex min-w-0 flex-1 flex-col ml-1">
                    <span class="truncate text-sm font-medium mb-2">{{ profile.name }}</span>
                    <span class="truncate text-xs text-muted-foreground"> {{ profile.depth === 'full' ? 'Full' : 'Headers' }} · {{ scopeOf(profile) }} </span>
                  </span>
                  <Badge v-if="profile.id === settings.activeId" variant="success" class="shrink-0 text-[11px]">Active</Badge>
                </MotionButton>

                <Separator v-if="settings.profiles.length > 0" class="my-1" />

                <Button variant="ghost" size="sm" class="justify-start text-muted-foreground" @click="createProfile"> <Plus /> New </Button>
              </div>
            </Card>
          </div>
        </div>

        <MotionDiv
          v-if="!selected && activePreset"
          :key="`preset-${activePreset.id}`"
          :initial="{ opacity: 0, filter: 'blur(6px)' }"
          :animate="{ opacity: 1, filter: 'blur(0px)' }"
          :transition="spring"
        >
          <Card class="flex flex-col gap-5 p-4">
            <div class="flex items-start justify-between gap-3">
              <div class="flex flex-col gap-1">
                <span class="text-lg font-medium">{{ activePreset.name }}</span>
                <span class="text-xs text-muted-foreground">Built-in preset · read-only</span>
              </div>
              <Badge variant="secondary" class="shrink-0">Preset</Badge>
            </div>

            <div class="flex flex-col gap-3">
              <Label>User-Agent</Label>
              <div class="rounded-md border bg-muted/40 px-3 py-2 text-xs break-all select-all">{{ activePreset.ua }}</div>
            </div>

            <div class="flex flex-col gap-3">
              <Label>Depth</Label>
              <span class="flex items-center gap-3 text-xs">
                <span class="flex items-center gap-1 text-emerald-600"> <Check class="size-3" /> Headers </span>
                <span class="flex items-center gap-1 text-emerald-600"> <Check class="size-3" /> In-page </span>
              </span>
            </div>
          </Card>
        </MotionDiv>

        <Card v-else-if="!selected">
          <div class="flex flex-col items-center gap-3 py-16">
            <p class="text-sm text-muted-foreground">No profiles yet</p>
            <Button @click="createProfile"> <Plus /> New profile </Button>
          </div>
        </Card>

        <MotionDiv v-else :key="selected.id" :initial="{ opacity: 0, filter: 'blur(6px)' }" :animate="{ opacity: 1, filter: 'blur(0px)' }" :transition="spring">
          <Card class="flex flex-col gap-5 p-4">
            <div class="flex flex-col gap-4">
              <Label for="preset">Start from preset</Label>
              <Select id="preset" :model-value="presetValue" :options="presetOptions" placeholder="Custom UA" @update:model-value="onPresetChange" />
            </div>

            <div class="flex flex-col gap-4">
              <Label for="name">Name</Label>
              <Input id="name" :model-value="draft.name" placeholder="e.g. Mobile site" @update:model-value="(value: string) => patch({ name: value })" />
            </div>

            <div class="flex flex-col gap-4">
              <div class="flex items-center justify-between">
                <Label for="ua">User-Agent</Label>
                <span v-if="!customPick && presetFor(draft.ua)" class="text-[9px] text-muted-foreground"> Preset {{ presetName(draft.ua) }} </span>
              </div>
              <Textarea
                id="ua"
                :rows="2"
                spellcheck="false"
                class="min-h-16 text-xs break-all"
                :model-value="draft.ua"
                placeholder="Mozilla/5.0 ..."
                @update:model-value="(value: string) => patch({ ua: value })"
              />
            </div>

            <div class="flex flex-col gap-4">
              <Label>Depth</Label>
              <SegmentedControl
                :model-value="draft.depth"
                :options="[
                  { value: 'full', label: 'Full spoof' },
                  { value: 'headers', label: 'Headers only' },
                ]"
                @update:model-value="(value: string) => patch({ depth: value as Profile['depth'] })"
              />
              <span class="flex items-center gap-3 text-xs">
                <span class="flex items-center gap-1 text-emerald-600"> <Check class="size-3" /> Headers </span>
                <span :class="['flex items-center gap-1', draft.depth === 'full' ? 'text-emerald-600' : 'text-muted-foreground']">
                  <Check v-if="draft.depth === 'full'" class="size-3" />
                  <X v-else class="size-3" />
                  In-page
                </span>
              </span>
            </div>

            <div class="flex flex-col gap-4">
              <div class="flex items-center gap-1.5">
                <Label for="include">Include URLs</Label>
                <InfoTooltip text="One domain per line, empty = all sites" />
              </div>
              <Textarea
                id="include"
                :rows="2"
                spellcheck="false"
                class="text-xs"
                :model-value="draft.include.join('\n')"
                :placeholder="'example.com\nmail.example.com'"
                @update:model-value="(value: string) => patch({ include: value.split('\n') })"
              />
            </div>

            <div class="flex flex-col gap-4">
              <div class="flex items-center gap-1.5">
                <Label for="exclude">Exclude URLs</Label>
                <InfoTooltip text="One domain per line, takes priority over include" />
              </div>
              <Textarea
                id="exclude"
                :rows="2"
                spellcheck="false"
                class="text-xs"
                :model-value="draft.exclude.join('\n')"
                placeholder="intranet.example.com"
                @update:model-value="(value: string) => patch({ exclude: value.split('\n') })"
              />
            </div>

            <div class="flex flex-wrap items-center gap-4">
              <Button @click="commit()">Save</Button>
              <Button variant="destructive" @click="remove">Delete</Button>
              <Button variant="outline" @click="duplicate"> <Copy /> Duplicate </Button>
              <span class="flex-1" />
              <Badge v-if="dirty" variant="outline" class="text-muted-foreground">Unsaved</Badge>
            </div>
          </Card>
        </MotionDiv>
      </div>
    </div>
  </Toaster>
</template>
