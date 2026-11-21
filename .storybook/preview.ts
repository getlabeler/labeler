import type { Preview } from '@storybook/react';
import '../src/index.css';

// Polyfill/Mock Chrome extension APIs in Storybook when running outside an extension runtime
if (typeof window !== 'undefined') {
  const memoryStore: Record<string, any> = {};
  const anyWindow = window as any;

  if (!anyWindow.chrome?.storage) {
    anyWindow.chrome = {
      ...anyWindow.chrome,
      storage: {
        local: {
          get: (keys: string | string[] | Record<string, any> | null, callback?: (items: any) => void) => {
            const result: Record<string, any> = {};
            if (typeof keys === 'string') {
              result[keys] = memoryStore[keys];
            } else if (Array.isArray(keys)) {
              keys.forEach((k) => { result[k] = memoryStore[k]; });
            } else if (keys && typeof keys === 'object') {
              Object.keys(keys).forEach((k) => {
                result[k] = memoryStore[k] !== undefined ? memoryStore[k] : keys[k];
              });
            } else {
              Object.assign(result, memoryStore);
            }
            if (callback) callback(result);
            return Promise.resolve(result);
          },
          set: (items: Record<string, any>, callback?: () => void) => {
            Object.assign(memoryStore, items);
            if (callback) callback();
            return Promise.resolve();
          },
          remove: (keys: string | string[], callback?: () => void) => {
            const toRemove = Array.isArray(keys) ? keys : [keys];
            toRemove.forEach((k) => delete memoryStore[k]);
            if (callback) callback();
            return Promise.resolve();
          },
          clear: (callback?: () => void) => {
            Object.keys(memoryStore).forEach((k) => delete memoryStore[k]);
            if (callback) callback();
            return Promise.resolve();
          },
        },
        sync: {
          get: (keys: any, cb?: any) => anyWindow.chrome.storage.local.get(keys, cb),
          set: (items: any, cb?: any) => anyWindow.chrome.storage.local.set(items, cb),
        },
        onChanged: {
          addListener: () => {},
          removeListener: () => {},
        },
      },
      runtime: {
        sendMessage: (_msg: any, callback?: any) => {
          if (callback) callback({ success: true });
          return Promise.resolve({ success: true });
        },
        onMessage: {
          addListener: () => {},
          removeListener: () => {},
        },
      },
    };
  }
}

const customViewports = {
  popupCompact: {
    name: 'Extension Popup (Compact - 360px)',
    styles: {
      width: '360px',
      height: '480px',
    },
  },
  popupStandard: {
    name: 'Extension Popup (Standard - 420px)',
    styles: {
      width: '420px',
      height: '560px',
    },
  },
  fullPage: {
    name: 'Full Web Page (Injected Banner)',
    styles: {
      width: '1280px',
      height: '800px',
    },
  },
};

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    viewport: {
      viewports: customViewports,
      defaultViewport: 'popupStandard',
    },
  },
};

export default preview;
