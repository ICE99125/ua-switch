import { browser } from 'wxt/browser';
import { loadSettings, watchSettings } from '@/lib/store';
import { activeBadge, activeProfile, normalizeDomain, resolveFor, type Settings } from '@/lib/ua';

const IS_FIREFOX = import.meta.env.FIREFOX;
const RULE_ID = 1;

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

/** 每次请求都要对头部做一次判断，用 Set 代替 11 项 includes */
const CH_HEADER_SET = new Set(CH_HEADERS);

/* ---------------------------- 解析缓存 ---------------------------- */

/**
 * 一页里同一台主机要发上百个请求，而 resolveFor 内部是两串域名正则。
 * 按 hostname 记一次结果（连 null 一起记），设置变动时整体清空。
 */
const HOST_CACHE_LIMIT = 256;
const hostCache = new Map<string, ReturnType<typeof resolveFor>>();

function resolveCached(host: string) {
  if (hostCache.has(host)) return hostCache.get(host)!;
  const target = resolveFor(current, host);
  if (hostCache.size >= HOST_CACHE_LIMIT) {
    const oldest = hostCache.keys().next().value;
    if (oldest !== undefined) hostCache.delete(oldest);
  }
  hostCache.set(host, target);
  return target;
}

function headerAction(ua: string) {
  return {
    type: 'modifyHeaders' as const,
    requestHeaders: [
      { header: 'user-agent', operation: 'set' as const, value: ua },
      ...CH_HEADERS.map((header) => ({ header, operation: 'remove' as const })),
    ],
  };
}

/** 只有真正影响规则内容的字段变了才需要重写动态规则 */
function ruleKey(settings: Settings): string {
  const profile = activeProfile(settings);
  if (!settings.enabled || !profile?.ua) return 'off';
  return JSON.stringify([profile.ua, profile.include, profile.exclude]);
}

let lastRuleKey: string | null = null;
let syncChain: Promise<void> = Promise.resolve();

async function writeRules(settings: Settings) {
  const profile = activeProfile(settings);
  const addRules: any[] = [];

  if (settings.enabled && profile?.ua) {
    const condition: any = { resourceTypes: RESOURCE_TYPES };
    const include = profile.include.map(normalizeDomain).filter(Boolean);
    const exclude = profile.exclude.map(normalizeDomain).filter(Boolean);
    if (include.length) condition.requestDomains = include;
    else condition.urlFilter = '*';
    if (exclude.length) condition.excludedRequestDomains = exclude;

    addRules.push({ id: RULE_ID, priority: 1, action: headerAction(profile.ua), condition });
  }

  // 固定先删同一个 id 再写：既省掉 getDynamicRules 那次 IPC，也不会撞
  // "Rule with ID 1 already exists"（并发写时曾把这个错误吞进 catch，规则静默丢失）
  await browser.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ID], addRules });
}

/** 串行队列：快速连点设置时不会两次写入交错 */
function syncRules(settings: Settings): Promise<void> {
  const key = ruleKey(settings);
  if (key === lastRuleKey) return syncChain;

  syncChain = syncChain
    .then(() => writeRules(settings))
    .then(() => {
      lastRuleKey = key;
    })
    .catch((err) => {
      lastRuleKey = null; // 失败不记账，下次设置变化会重试
      console.warn('[ua-switch] sync rules failed', err);
    });

  return syncChain;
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
      // 伪装关闭时直接放行，不做解析（阻塞式监听器每多一步都拖住整条通道）
      if (!current.enabled) return;
      const target = resolveCached(hostnameOf(details.url));
      if (!target) return;

      const headers = (details.requestHeaders ?? []).filter(
        (header: any) => !CH_HEADER_SET.has(String(header.name).toLowerCase()),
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
  if (w.__uaSwitchApplied === ua && navigator.userAgent === ua) return true;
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

  // 回传给后台：确认本帧真的改成功，内容脚本据此决定要不要补注入
  try {
    return navigator.userAgent === ua;
  } catch {
    return false;
  }
}

async function injectIntoFrame(tabId: number, frameId: number, ua: string): Promise<boolean> {
  try {
    const results = await browser.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      world: 'MAIN',
      func: patchNavigator,
      args: [ua],
    });
    return results?.[0]?.result === true;
  } catch {
    /* 受限页面（chrome://、扩展商店等）无法注入，忽略 */
    return false;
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
  hostCache.clear(); // 规则变了，缓存的解析结果就都作废
  updateBadge(settings);
  if (IS_FIREFOX) return;
  await syncRules(settings);
}

/** 设置就绪后，内容脚本的问询才能拿到正确结果 */
let ready: Promise<void> = Promise.resolve();

export default defineBackground(() => {
  if (IS_FIREFOX) setupWebRequest();

  ready = loadSettings().then(applySettings);
  browser.runtime.onInstalled.addListener(() => loadSettings().then(applySettings));
  browser.runtime.onStartup.addListener(() => loadSettings().then(applySettings));
  watchSettings(applySettings);

  /**
   * 内容脚本只报 hostname，作用域判断放到后台做：
   * 免掉每帧一次 storage 读取 + normalizeSettings，也让整帧只注入一次。
   */
  if (IS_FIREFOX) return;
  browser.runtime.onMessage.addListener((message: any, sender: any, sendResponse: any) => {
    if (message?.type !== 'apply-ua' || typeof message.host !== 'string') return;

    ready.then(async () => {
      const target = resolveCached(message.host);
      if (!target) {
        sendResponse({ mode: 'off' });
        return;
      }
      if (target.depth !== 'full') {
        sendResponse({ mode: 'headers' });
        return;
      }

      const tabId = sender.tab?.id;
      if (tabId == null) {
        sendResponse({ mode: 'off' });
        return;
      }
      const applied = await injectIntoFrame(tabId, sender.frameId ?? 0, target.ua);
      sendResponse({ mode: 'full', applied });
    });
    return true; // Chrome 用 sendResponse 回异步结果，通道保持打开
  });
});
