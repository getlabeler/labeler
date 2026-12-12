# Labeler

Labeler is a browser extension that labels web pages and tabs so you can always see which account, environment or system you are using. Write a rule for a site, such as "red banner and `PROD` tab prefix on `app.example.com`", and Labeler shows it every time you open that site.

It works in Chrome, Edge and Firefox.

![A red production banner on a page, with the Labeler side panel open](docs/images/banner-and-panel.png)

## Features

- **Indicators**: top and bottom banners, corner badges, diagonal corner banners, page borders, tab title prefixes and suffixes, and colored tab groups.
- **Values from the page**: read part of the URL, a cookie, a `localStorage` or `sessionStorage` key, or a `<meta>` element. Show the value in a label, for example `Tenant: acme-eu`.
- **Transformations**: turn raw values into readable ones with lookups, case changes, trimming, regex replacement, URL and Base64 decoding, and fallbacks.
- **Conditions**: show an action only when a condition holds, for example `$ROLE == 'admin'`.
- **Isolated from the page**: labels are drawn in a Shadow DOM, so the site's CSS can't hide or restyle them.
- **Portable configuration**: every rule is plain JSON. Export and import files, or share one configuration as a share code.
- **Private**: Labeler makes no network requests and has no analytics. See [Privacy](#privacy).

## Install

<!-- TODO: add Chrome Web Store, Edge Add-ons and Firefox Add-ons links once the listings are live. -->

To run Labeler now, build it from source and load it unpacked. See [Development](#development).

## Quick start

1. Open the Labeler side panel (in Firefox, the sidebar) from the toolbar icon.
2. Add a configuration and give it a name, such as `Production`.
3. Add a trigger for the site, such as the domain `app.example.com`.
4. Add an action, such as a red top banner with the text `PRODUCTION`.
5. Save, then open the site. The banner appears.

![The configuration editor in the side panel](docs/images/editor.png)

## How it works

Each configuration is a small pipeline that runs on every page:

1. **Triggers** decide whether the configuration applies to the page. A trigger matches an exact domain, a wildcard such as `*.staging.example.com`, or a regular expression on the URL. At least one trigger is required. If any trigger matches, the configuration applies.
2. **Extractions** (optional) read values from the page into variables.
3. **Transformations** (optional) change those values.
4. **Actions** draw the indicators. Text can include variables as `{{$NAME}}`.

When several configurations match a page, the first one in the list wins. Drag configurations in the list to change their order.

### Example

This configuration labels a staging site and, for admins only, shows who is signed in:

```json
{
  "schemaVersion": 1,
  "configurations": [
    {
      "id": "acme-staging",
      "name": "Acme Staging",
      "triggers": [
        { "type": "host", "pattern": "staging.acme.example" }
      ],
      "extractions": [
        { "type": "local-storage", "key": "acme_role", "targetVariable": "ROLE", "defaultValue": "viewer" }
      ],
      "actions": [
        { "type": "diagonal-banner", "corner": "top-right", "color": "#f97316", "text": "STAGING" },
        { "type": "browser-tab", "mode": "prefix", "text": "STAGING", "color": "#f97316", "groupTab": true },
        {
          "type": "banner",
          "position": "top",
          "color": "#b45309",
          "textColor": "#ffffff",
          "text": "Signed in as {{$ROLE}} on staging",
          "predicate": "$ROLE == 'admin'"
        }
      ]
    }
  ]
}
```

The full behavior of each stage is specified in [`specs/`](./specs):

| Folder | Covers |
|---|---|
| [`01-trigger`](./specs/01-trigger) | Domain, wildcard and regex matching |
| [`02-extract`](./specs/02-extract) | URL, cookie, web storage and meta extraction |
| [`03-transform`](./specs/03-transform) | Transformation steps |
| [`04-action`](./specs/04-action) | Each indicator and its options |
| [`05-configuration`](./specs/05-configuration) | JSON schema, import and export, sharing |
| [`06-user-interface`](./specs/06-user-interface) | Side panel and editor |

## Privacy

Labeler needs access to every site so that it can check your triggers. It reads a cookie, storage key or meta element only when one of your configurations names it, and only on pages where that configuration applies. It cannot read `HttpOnly` cookies. Your configurations stay in your browser's extension storage, and nothing is sent anywhere.

Read the full [privacy policy](./PRIVACY.md).

## Development

### Requirements

- [Bun](https://bun.sh) 1.4.5, the version pinned in `package.json`. npm and Node.js are not used.
- Chrome, Edge or Firefox 142 or later.

### Build and load

```bash
bun install
bun run build
```

This writes unpacked extensions to `build/chrome/` (for Chrome and Edge) and `build/firefox/`.

- **Chrome or Edge**: open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick `build/chrome/`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `build/firefox/manifest.json`.

To build the store packages and check that the Firefox package is reproducible, see [BUILD.md](./BUILD.md).

### Other commands

| Command | What it does |
|---|---|
| `bun run dev` | Runs the side panel UI in a normal browser tab, with hot reload |
| `bun run storybook` | Opens the component workbench on port 6006 |
| `bun run lint` | Runs ESLint |
| `bun run lint:firefox` | Runs `web-ext lint` on the Firefox build |
| `bun test` | Runs the unit tests |

### End-to-end tests

The Playwright tests load the built extension and run it against local mock sites. Playwright starts the mock server itself, and the test browsers resolve the test domains to `127.0.0.1`, so you do not need to change `/etc/hosts`.

```bash
bun run test:install-browsers   # once: download Chromium for Playwright
bun run build                   # the tests load build/chrome/ and build/firefox/
bun run test:e2e                # Chromium
```

| Command | What it does |
|---|---|
| `bun run test:e2e:edge` | Runs the full suite on Edge, if Edge is installed |
| `bun run test:e2e:firefox` | Runs a smaller set of specs on Firefox (run `bun run test:install-browsers:firefox` once first) |
| `bun run test:e2e:all` | Runs every browser |
| `bun run test:e2e:docker` | Runs every browser in Docker. It needs only Docker. |
| `bun run test:ui` | Opens Storybook, the mock sites and the Playwright UI together |

To open the mock sites in your own browser, run `bun run test:mocks`. Then run `bun run test:setup-hosts` once to add the test domains to `/etc/hosts`. This step uses sudo. `bun run test:remove-hosts` removes them.

## Security

Please don't report vulnerabilities in public issues. See [SECURITY.md](./SECURITY.md) for how to report one privately.

## License

Labeler is licensed under the [Apache License 2.0](./LICENSE). Third-party components are listed in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
