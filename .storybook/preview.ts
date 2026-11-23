import type { Preview } from '@storybook/react';
import React from 'react';
import '../src/index.css';
// The Add/Edit Configuration form styles (stages, action editor) live in App.css.
import '../src/App.css';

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
      tabs: {
        query: (_queryInfo: any, callback?: (tabs: any[]) => void) => {
          const currentUrl = anyWindow.__MOCK_TAB_URL__ || 'https://prod-us-east-cluster.internal.k8s.io/dashboard';
          const tabs = [{ id: 101, url: currentUrl, title: 'Kubernetes Production Cluster' }];
          if (callback) callback(tabs);
          return Promise.resolve(tabs);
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
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Global 60-30-10 Light/Dark theme toggle',
      defaultValue: 'light',
      toolbar: {
        icon: 'mirror',
        items: [
          { value: 'light', title: '☀️ Light Mode' },
          { value: 'dark', title: '🌙 Dark Mode' },
        ],
        showName: true,
        dynamicTitle: true,
      },
    },
    simulatedTabUrl: {
      name: 'Active Tab URL',
      description: 'Simulate Chrome browser tab URL for live rule evaluation',
      defaultValue: 'https://prod-us-east-cluster.internal.k8s.io/dashboard',
      toolbar: {
        icon: 'browser',
        items: [
          {
            value: 'https://prod-us-east-cluster.internal.k8s.io/dashboard',
            title: '☸️ Prod K8s Cluster (Matches #1 Winning)',
          },
          {
            value: 'https://staging-api.internal.net/cluster/stage-2',
            title: '🧪 Staging Cluster (Matches #2)',
          },
          {
            value: 'https://github.com/my-org/labeler',
            title: '🐙 GitHub (No Match / Unmatched)',
          },
        ],
        showName: true,
      },
    },
  },
  decorators: [
    (Story, context) => {
      const theme = context.globals.theme || 'light';
      const tabUrl = context.globals.simulatedTabUrl || 'https://prod-us-east-cluster.internal.k8s.io/dashboard';

      if (typeof window !== 'undefined') {
        const anyWindow = window as any;
        anyWindow.__MOCK_TAB_URL__ = tabUrl;
        document.documentElement.setAttribute('data-theme', theme);
      }

      return React.createElement(
        'div',
        {
          'data-theme': theme,
          style: {
            minHeight: '100%',
            backgroundColor: 'var(--bg-root)',
            color: 'var(--text-main)',
            fontFamily: 'var(--font-sans)',
            boxSizing: 'border-box',
          },
        },
        React.createElement(Story)
      );
    },
  ],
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
