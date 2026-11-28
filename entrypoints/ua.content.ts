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

/**
 * Chrome / Edge：document_start 读配置，命中规则时让后台注入 MAIN world。
 * MV3 service worker 冷启动时首条消息可能丢，所以带短重试；
 * 文档就绪后再补一次，防止首次注入落在过渡 realm（补丁本身幂等）。
 */
export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  allFrames: true,
  matchAboutBlank: true,
  async main() {
    const settings = await loadSettings();
    const target = resolveFor(settings, location.hostname);
    // 仅请求头模式不动页面里的 navigator
    if (!target || target.depth !== 'full') return;
    const ua = target.ua;

    if (import.meta.env.FIREFOX) {
      const tryPatch = () => patchFirefoxPage(ua);
      // 连续两遍：第一遍会预热 wrappedJSObject，个别属性首次写入可能失败，第二遍补齐
      tryPatch();
      const ok = tryPatch();
      // 首屏偶尔只写进去一部分属性，短延时补两次（幂等）
      if (!ok) {
        setTimeout(tryPatch, 40);
        setTimeout(tryPatch, 160);
      }
      if (document.readyState === 'loading') {
        const onChange = () => {
          if (document.readyState === 'loading') return;
          patchFirefoxPage(ua);
          if (document.readyState === 'complete') document.removeEventListener('readystatechange', onChange);
        };
        document.addEventListener('readystatechange', onChange);
      }
      return;
    }

    const ping = () =>
      browser.runtime
        .sendMessage({ type: 'apply-ua', ua })
        .then(() => true)
        .catch(() => false);

    const applyWithRetry = async () => {
      for (let i = 0; i < 4; i++) {
        if (await ping()) return;
        await new Promise((resolve) => setTimeout(resolve, 70));
      }
    };

    applyWithRetry();

    if (document.readyState === 'loading') {
      const onChange = () => {
        if (document.readyState === 'loading') return;
        ping();
        if (document.readyState === 'complete') document.removeEventListener('readystatechange', onChange);
      };
      document.addEventListener('readystatechange', onChange);
    }
  },
});
