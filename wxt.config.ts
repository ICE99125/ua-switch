import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-vue'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: ({ browser }) => {
    const base = {
      name: 'UA Switch',
      description: 'Switch browser User-Agent freely',
    };

    if (browser === 'firefox') {
      return {
        ...base,
        permissions: ['storage', 'tabs', 'webRequest', 'webRequestBlocking', '<all_urls>'],
        browser_specific_settings: {
          gecko: {
            id: 'ua-switch@local.ext',
            strict_min_version: '115.0',
            // AMO now requires every add-on to state what it collects.
            data_collection_permissions: { required: ['none'] },
          },
        },
      } as any;
    }

    return {
      ...base,
      permissions: ['storage', 'declarativeNetRequest', 'declarativeNetRequestWithHostAccess', 'scripting', 'tabs'],
      host_permissions: ['<all_urls>'],
    };
  },
});

