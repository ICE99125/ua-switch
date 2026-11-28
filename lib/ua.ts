export type Depth = 'full' | 'headers';

/** 一条命名配置：UA + 伪装深度 + 生效域名 */
export interface Profile {
  id: string;
  name: string;
  ua: string;
  depth: Depth;
  /** 生效域名，留空 = 所有站点 */
  include: string[];
  /** 排除域名 */
  exclude: string[];
}

export interface Settings {
  enabled: boolean;
  activeId: string;
  profiles: Profile[];
}

export interface Preset {
  id: string;
  name: string;
  badge: string;
  color: string;
  ua: string;
}

const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';

/** 预设配置 */
export const PRESETS: Preset[] = [
  { id: 'chrome-win', name: 'Windows · Chrome', badge: 'CH', color: '#4285f4', ua: CHROME_WIN },

  {
    id: 'edge-win',
    name: 'Windows · Edge',
    badge: 'ED',
    color: '#0f6cbd',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
  },
  {
    id: 'firefox-win',
    name: 'Windows · Firefox',
    badge: 'FF',
    color: '#ff7139',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0',
  },
  {
    id: 'safari-mac',
    name: 'macOS · Safari',
    badge: 'SF',
    color: '#0fb5ee',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  },
  {
    id: 'chrome-mac',
    name: 'macOS · Chrome',
    badge: 'CH',
    color: '#4285f4',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  },
  {
    id: 'iphone',
    name: 'iPhone',
    badge: 'iOS',
    color: '#22c55e',
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'ipad',
    name: 'iPad',
    badge: 'iPad',
    color: '#22c55e',
    ua: 'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  },
  {
    id: 'android',
    name: 'Android',
    badge: 'AN',
    color: '#3ddc84',
    ua: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  },
];

export function newId(): string {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** 面板顶部只展示桌面端预设 */
export const QUICK_PRESET_IDS = ['chrome-win', 'edge-win', 'firefox-win', 'safari-mac'];

export const QUICK_PRESETS: Preset[] = PRESETS.filter((preset) => QUICK_PRESET_IDS.includes(preset.id));

/** 预设不是真实的配置记录，用固定前缀的虚拟 id 直接当当前配置 */
export const presetActiveId = (presetId: string) => `preset:${presetId}`;

export function presetFromActiveId(id: string): Preset | undefined {
  return id.startsWith('preset:') ? PRESETS.find((preset) => preset.id === id.slice(7)) : undefined;
}

export function presetProfile(preset: Preset): Profile {
  return {
    id: presetActiveId(preset.id),
    name: preset.name,
    ua: preset.ua,
    depth: 'full',
    include: [],
    exclude: [],
  };
}

export function presetFor(ua: string): Preset | undefined {
  return PRESETS.find((p) => p.ua === ua);
}

export function presetName(ua: string): string {
  return presetFor(ua)?.name ?? 'Custom';
}

export function profileFromPreset(preset: Preset, extra: Partial<Profile> = {}): Profile {
  return {
    id: newId(),
    name: preset.name,
    ua: preset.ua,
    depth: 'full',
    include: [],
    exclude: [],
    ...extra,
  };
}

export const DEFAULT_PROFILE: Profile = {
  id: 'profile-default',
  name: 'Windows · Chrome',
  ua: CHROME_WIN,
  depth: 'full',
  include: [],
  exclude: [],
};

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  activeId: presetActiveId('chrome-win'),
  profiles: [],
};

/** 当前配置：自定义配置优先，其次是把预设当虚拟配置 */
export function profileForId(settings: Settings, id: string): Profile | undefined {
  const saved = settings.profiles.find((p) => p.id === id);
  if (saved) return saved;
  const preset = presetFromActiveId(id);
  return preset ? presetProfile(preset) : undefined;
}

export function activeProfile(settings: Settings): Profile | undefined {
  return profileForId(settings, settings.activeId) ?? settings.profiles[0];
}

/** 把用户输入的域名统一成页面判定和 DNR 规则都能用的裸域名 */
export function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^\*\./, '')
    .replace(/\/.*$/, '')
    .trim();
}

/** 域名匹配：example.com 命中 a.example.com */
export function matchDomain(host: string, domain: string): boolean {
  const h = normalizeDomain(host);
  const d = normalizeDomain(domain);
  if (!h || !d) return false;
  return h === d || h.endsWith(`.${d}`);
}

/** 检查主机是否在配置的作用域内 */
export function inScope(profile: Profile, host: string): boolean {
  if (profile.exclude.some((domain) => matchDomain(host, domain))) return false;
  if (profile.include.length === 0) return true;
  return profile.include.some((domain) => matchDomain(host, domain));
}

export interface Resolved {
  profile: Profile;
  ua: string;
  depth: Depth;
}

/** 当前站点实际生效的配置；null 表示保持真实 UA */
export function resolveFor(settings: Settings, host: string): Resolved | null {
  if (!settings.enabled) return null;
  const profile = activeProfile(settings);
  if (!profile || !profile.ua) return null;
  if (!inScope(profile, host)) return null;
  return { profile, ua: profile.ua, depth: profile.depth };
}

/** 工具栏角标：预设生效时显示预设短标签，自定义配置统一显示品牌蓝 UA */
export function activeBadge(settings: Settings): { text: string; color: string } | null {
  if (!settings.enabled) return null;
  const profile = activeProfile(settings);
  if (!profile || !profile.ua) return null;
  const preset = presetFromActiveId(settings.activeId);
  if (preset) return { text: preset.badge, color: preset.color };
  return { text: 'UA', color: '#0066FF' };
}

/** 数组或类数组（历史写入把数组存成了对象）都当作列表 */
function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value && typeof value === 'object' ? Object.values(value as Record<string, unknown>) : [];
}

function cleanDomains(list: unknown): string[] {
  return asArray(list)
    .filter((item): item is string => typeof item === 'string')
    .map(normalizeDomain)
    .filter(Boolean);
}

function cleanProfile(raw: any): Profile | null {
  if (!raw || typeof raw !== 'object') return null;
  const ua = typeof raw.ua === 'string' ? raw.ua.trim() : '';
  if (!ua) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newId(),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : presetName(ua),
    ua,
    depth: raw.depth === 'headers' ? 'headers' : 'full',
    include: cleanDomains(raw.include),
    exclude: cleanDomains(raw.exclude),
  };
}

export function normalizeSettings(raw: unknown): Settings {
  const value = (raw ?? {}) as Partial<Settings>;
  const profiles = asArray(value.profiles)
    .map(cleanProfile)
    .filter((p): p is Profile => !!p);
  const requested = typeof value.activeId === 'string' ? value.activeId : '';
  const valid = profiles.some((p) => p.id === requested) || !!presetFromActiveId(requested);

  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : true,
    activeId: valid ? requested : (profiles[0]?.id ?? presetActiveId('chrome-win')),
    profiles,
  };
}
