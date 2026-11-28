import { browser } from 'wxt/browser';
import { loadSettings, watchSettings } from '@/lib/store';
import { activeBadge, activeProfile, normalizeDomain, resolveFor, type Settings } from '@/lib/ua';

const IS_FIREFOX = import.meta.env.FIREFOX;

/** 需要改写 UA 请求头的资源类型（Chrome DNR） */
const RESOURCE_TYPES = [
  'main_frame',
  'sub_frame',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xmlhttprequest',
  'ping',
  'csp_report',
  'media',
  'other',
];

/** UA 换了，客户端提示头必须一致，直接摘掉 */
const CH_HEADERS = [
  'sec-ch-ua',
  'sec-ch-ua-mobile',
  'sec-ch-ua-platform',
  'sec-ch-ua-platform-version',
  'sec-ch-ua-model',
  'sec-ch-ua-full-version',
  'sec-ch-ua-full-version-list',
  'sec-ch-ua-arch',
  'sec-ch-ua-bitness',
  'sec-ch-ua-wow64',
  'sec-ch-ua-form-factors',
];

function headerAction(ua: string) {
  return {
    type: 'modifyHeaders' as const,
    requestHeaders: [
      { header: 'user-agent', operation: 'set' as const, value: ua },
      ...CH_HEADERS.map((header) => ({ header, operation: 'remove' as const })),
    ],
  };
}

async function syncRules(settings: Settings) {
  try {
    const existing = await browser.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.map((rule) => rule.id);
    const addRules: any[] = [];
    const profile = activeProfile(settings);

    if (settings.enabled && profile?.ua) {
      const condition: any = { resourceTypes: RESOURCE_TYPES };
      const include = profile.include.map(normalizeDomain).filter(Boolean);
      const exclude = profile.exclude.map(normalizeDomain).filter(Boolean);
      if (include.length) condition.requestDomains = include;
      else condition.urlFilter = '*';
      if (exclude.length) condition.excludedRequestDomains = exclude;

      addRules.push({ id: 1, priority: 1, action: headerAction(profile.ua), condition });
    }

    await browser.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  } catch (err) {
    console.warn('[ua-switch] sync rules failed', err);
  }
}

/* ------------------------------ Firefox ------------------------------ */

let current: Settings = { enabled: true, activeId: '', profiles: [] };

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/** Firefox 没有 DNR 的 modifyHeaders 稳定性，用阻塞式 webRequest */
function setupWebRequest() {
  browser.webRequest.onBeforeSendHeaders.addListener(
    (details: any) => {
      const target = resolveFor(current, hostnameOf(details.url));
      if (!target) return;

      const headers = (details.requestHeaders ?? []).filter(
        (header: any) => !CH_HEADERS.includes(String(header.name).toLowerCase()),
      );
      const index = headers.findIndex((header: any) => String(header.name).toLowerCase() === 'user-agent');
      if (index >= 0) headers[index].value = target.ua;
      else headers.push({ name: 'User-Agent', value: target.ua });

      return { requestHeaders: headers };
    },
    { urls: ['<all_urls>'] },
    ['blocking', 'requestHeaders'] as any,
  );
}

/* --------------------------- Chrome / Edge --------------------------- */

/**
 * 注入到页面 MAIN world：覆盖 navigator 上的 UA 相关字段。
 * 由 scripting.executeScript 序列化执行，必须自包含（不能引用外部变量）。
 */
function patchNavigator(ua: string) {
  const w = window as any;
  // 已经打过且确实生效才跳过：早期注入可能落在过渡 realm，必须允许重打
  if (w.__uaSwitchApplied === ua && navigator.userAgent === ua) return;
  w.__uaSwitchApplied = ua;

  const Nav = Navigator.prototype as any;
  const set = (prop: string, get: () => unknown) => {
    const desc = { get, configurable: true, enumerable: true };
    try {
      Object.defineProperty(Nav, prop, desc);
    } catch {
      // 原型上不可覆盖时退化为实例自定义属性
      try {
        Object.defineProperty(window.navigator, prop, desc);
      } catch {
        /* 实在改不了就跳过 */
      }
    }
  };

  const mobile = /Mobile|Android|iPhone|iPad|iPod/.test(ua);
  const isApple = /iPhone|iPad|iPod/.test(ua);
  const platform = isApple
    ? 'iPhone'
    : /Android/.test(ua)
      ? 'Linux armv8l'
      : /Macintosh|Mac OS X/.test(ua)
        ? 'MacIntel'
        : /Windows/.test(ua)
          ? 'Win32'
          : /Linux/.test(ua)
            ? 'Linux x86_64'
            : navigator.platform;

  const vendor = /Firefox/.test(ua) ? '' : isApple ? 'Apple Computer, Inc.' : 'Google Inc.';

  set('userAgent', () => ua);
  set('appVersion', () => ua.replace(/^Mozilla\//, ''));
  set('platform', () => platform);
  set('vendor', () => vendor);

  const brand = /Edg\//.test(ua)
    ? 'Microsoft Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\/|CriOS\//.test(ua)
          ? 'Google Chrome'
          : '';
  const version = (ua.match(/(?:Chrome|CriOS|Edg|OPR|Firefox)\/([\d.]+)/) || [])[1] || '';
  const major = version.split('.')[0] || '1';
  const chPlatform = mobile
    ? isApple
      ? 'iOS'
      : 'Android'
    : /Windows/.test(ua)
      ? 'Windows'
      : /Macintosh|Mac OS X/.test(ua)
        ? 'macOS'
        : 'Linux';

  const brands = brand
    ? [
        { brand: 'Chromium', version: major },
        { brand, version: major },
        { brand: 'Not=A?Brand', version: '99' },
      ]
    : [];

  const uaData = {
    brands,
    mobile,
    platform: chPlatform,
    getHighEntropyValues(hints: string[]) {
      const high: Record<string, unknown> = {};
      if (hints.includes('brands')) high.brands = brands;
      if (hints.includes('fullVersionList')) high.fullVersionList = brands.map((b) => ({ ...b, version }));
      if (hints.includes('mobile')) high.mobile = mobile;
      if (hints.includes('platform')) high.platform = chPlatform;
      if (hints.includes('platformVersion')) high.platformVersion = '';
      if (hints.includes('architecture')) high.architecture = 'x86';
      if (hints.includes('bitness')) high.bitness = '64';
      if (hints.includes('model')) high.model = '';
      if (hints.includes('uaFullVersion')) high.uaFullVersion = version;
      if (hints.includes('wow64')) high.wow64 = false;
      return Promise.resolve(high);
    },
    toJSON() {
      return { brands, mobile, platform: chPlatform };
    },
  };

  // Firefox / Safari 没有 UA-CH，返回 undefined
  set('userAgentData', () => (brand && brand !== 'Firefox' ? uaData : undefined));
}

async function injectIntoFrame(tabId: number, frameId: number, ua: string) {
  try {
    await browser.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      world: 'MAIN',
      func: patchNavigator,
      args: [ua],
    });
  } catch {
    /* 受限页面（chrome://、扩展商店等）无法注入，忽略 */
  }
}

/* ------------------------------- 入口 -------------------------------- */

/** 工具栏角标：有伪装时显示短标签，关闭即清除 */
function updateBadge(settings: Settings) {
  // polyfill 访问不存在的命名空间会抛错，必须包起来
  let api: any;
  try {
    api = (browser as any).action ?? (browser as any).browserAction;
  } catch {
    return;
  }
  if (!api?.setBadgeText) return;

  const badge = activeBadge(settings);
  try {
    api.setBadgeText({ text: badge?.text ?? '' });
    if (badge) {
      api.setBadgeBackgroundColor({ color: badge.color });
      api.setBadgeTextColor?.({ color: '#ffffff' });
    }
  } catch {
    /* 某些浏览器不支持文本角标 */
  }
}

async function applySettings(settings: Settings) {
  current = settings;
  updateBadge(settings);
  if (IS_FIREFOX) return;
  await syncRules(settings);
}

export default defineBackground(() => {
  if (IS_FIREFOX) setupWebRequest();

  loadSettings().then(applySettings);
  browser.runtime.onInstalled.addListener(() => loadSettings().then(applySettings));
  browser.runtime.onStartup.addListener(() => loadSettings().then(applySettings));
  watchSettings(applySettings);

  if (!IS_FIREFOX) {
    browser.runtime.onMessage.addListener((message: any, sender) => {
      if (message?.type !== 'apply-ua' || typeof message.ua !== 'string') return;
      const tabId = sender.tab?.id;
      if (tabId == null) return;
      injectIntoFrame(tabId, sender.frameId ?? 0, message.ua);
    });
  }
});
