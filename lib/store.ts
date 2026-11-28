import { browser } from 'wxt/browser';
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from './ua';

const KEY = 'ua-switch.settings';

export async function loadSettings(): Promise<Settings> {
  try {
    const data = await browser.storage.local.get(KEY);
    return normalizeSettings(data?.[KEY]);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Storage 序列化不会展开 Vue 的响应式代理，先转成纯数据再写入。 */
export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ [KEY]: JSON.parse(JSON.stringify(settings)) });
}

export function watchSettings(cb: (settings: Settings) => void): void {
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[KEY]) return;
    cb(normalizeSettings(changes[KEY].newValue));
  });
}
