import { browser } from 'wxt/browser';
import { loadSettings } from '@/lib/store';
import { resolveFor } from '@/lib/ua';

/**
 * Firefox：内容脚本通过 wrappedJSObject 直接在页面 compartment 里改写 navigator。
 * 描述符里的 getter 必须用 exportFunction 导出，否则页面拿不到函数。
 */
function patchFirefoxPage(ua: string): boolean {
  const page = (window as any).wrappedJSObject;
  if (!page?.Navigator?.prototype) return false;

  const exportFunction = (globalThis as any).exportFunction;
  const proto = page.Navigator.prototype;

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
            : page.navigator.platform;

  const vendor = /Firefox/.test(ua) ? '' : isApple ? 'Apple Computer, Inc.' : 'Google Inc.';

  const define = (prop: string, value: unknown) => {
    try {
      Object.defineProperty(proto, prop, {
        get: exportFunction(() => value, page),
        configurable: true,
        enumerable: true,
      });
      return true;
    } catch {
      try {
        Object.defineProperty(page.navigator, prop, {
          get: exportFunction(() => value, page),
          configurable: true,
          enumerable: true,
        });
        return true;
      } catch {
        return false; /* 改不了就跳过 */
      }
    }
  };
  const appVersion = ua.replace(/^Mozilla\//, '');
  const oscpu = isApple
    ? ''
    : /Windows/.test(ua)
      ? 'Windows NT 10.0; Win64; x64'
      : /Macintosh|Mac OS X/.test(ua)
        ? 'Intel Mac OS X 10.15'
        : /Android|Linux/.test(ua)
          ? 'Linux x86_64'
          : (page.navigator.oscpu ?? '');

  define('userAgent', ua);
  define('appVersion', appVersion);
  define('platform', platform);
  define('vendor', vendor);
  // Firefox 独有，会泄露真实系统
  define('oscpu', oscpu);

  // document_start 时 wrappedJSObject 偶尔半可用，逐项验证，失败交给调用方重试
  try {
    const actual = page.navigator;
    return actual.userAgent === ua && actual.appVersion === appVersion && actual.platform === platform;
  } catch {
    return false;
  }
}

type Reply = { mode: 'off' | 'headers' | 'full'; applied?: boolean };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Chrome：作用域判断交给后台（它持有内存里的 settings），内容脚本只报一个 hostname。
 * 相比原来每帧读一次 storage，省掉一次跨进程读取 + 一次全量 normalizeSettings。
 */
async function ask(host: string): Promise<Reply | null> {
  try {
    return (await browser.runtime.sendMessage({ type: 'apply-ua', host })) as Reply | null;
  } catch {
    // MV3 service worker 冷启动时首条消息可能丢，交给调用方重试
    return null;
  }
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  allFrames: true,
  matchAboutBlank: true,
  async main() {
    /* ------------------------------ Firefox ------------------------------ */
    if (import.meta.env.FIREFOX) {
      // Firefox 的 navigator 补丁只能在内容脚本自己的 compartment 里做，配置也就地读
      const settings = await loadSettings();
      const target = resolveFor(settings, location.hostname);
      // 仅请求头模式不动页面里的 navigator
      if (!target || target.depth !== 'full') return;

      const ua = target.ua;
      let applied = false;
      const tryPatch = () => {
        if (applied) return true; // 已经验证生效，不再重复跑正则和 defineProperty
        applied = patchFirefoxPage(ua);
        return applied;
      };

      tryPatch();
      // 保留原来的“紧接着再补一遍”：首遍可能只预热 wrappedJSObject
      if (!applied) tryPatch();
      // 首屏偶尔只写进去一部分属性，短延时补两次（幂等）
      if (!applied) {
        setTimeout(tryPatch, 40);
        setTimeout(tryPatch, 160);
      }
      if (!applied && document.readyState === 'loading') {
        const onChange = () => {
          if (document.readyState === 'loading') return;
          tryPatch();
          if (document.readyState === 'complete') document.removeEventListener('readystatechange', onChange);
        };
        document.addEventListener('readystatechange', onChange);
      }
      return;
    }

    /* ------------------------------ Chrome ------------------------------- */
    let reply: Reply | null = null;
    for (let i = 0; i < 4 && !reply; i++) {
      reply = await ask(location.hostname);
      if (!reply) await sleep(70);
    }
    if (!reply || reply.mode !== 'full') return;

    let applied = !!reply.applied;
    // 只在“首次没落地”时才挂 readyState 监听，省掉每帧一个空跑回调
    if (!applied && document.readyState === 'loading') {
      const onChange = () => {
        if (document.readyState === 'loading') return;
        if (document.readyState !== 'complete') return;
        document.removeEventListener('readystatechange', onChange);
        // 首次注入落在过渡 realm 时补一次；已经验证生效就不再打扰后台
        if (!applied) {
          ask(location.hostname).then((next) => {
            applied = !!(next && next.applied);
          });
        }
      };
      document.addEventListener('readystatechange', onChange);
    }
  },
});
