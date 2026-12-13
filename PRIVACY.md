# Labeler Privacy Policy

**Last updated:** 2026-12-07

Labeler is a browser extension that shows visual indicators — banners, borders, corner badges, tab titles and tab groups — on websites, based on rules that you write. This policy explains what the extension reads, what it stores, and what it does not do.

## Summary

- Labeler does **not** collect, transmit, sell or share any of your data. It makes no network requests.
- Everything it reads is used **inside your browser**, only to decide which indicator to show on the page you are viewing.
- Your configurations are stored **locally** in your browser's extension storage.
- There are no analytics, no telemetry, no advertising and no remote code.

## What Labeler reads

To evaluate your rules, Labeler's content script runs on the web pages you visit and reads:

| Data | When it is read | Why |
|---|---|---|
| **The page URL** (host name, port, path, query string and fragment) | On every page, and again when a single-page app changes the URL | To check which of your configurations apply to the page (triggers) and to extract values such as an environment name from the URL |
| **Cookies** visible to the page | Only for a cookie **name that one of your configurations references**, and only when that configuration applies to the page | To extract a value you asked for, e.g. a tenant or account ID |
| **localStorage and sessionStorage** of the page | Only for a **key that one of your configurations references**, and only when that configuration applies to the page | Same as above |
| **`<meta>` elements in the page head** (their `content` attribute) | Only for a meta **name or property that one of your configurations references**, and only when that configuration applies to the page | Same as above, e.g. the signed-in user name that a site puts in `<meta name="user-login">` |
| **The page title** (the title the page sets, without Labeler's own tab label) | Only when one of your configurations has a **page title extraction**, and only when that configuration applies to the page | Same as above, e.g. the project name that the Google Cloud console puts only in the title |

Some details about cookies, storage and meta elements:

- For a meta element, Labeler asks the page only for elements in the head whose `name` or `property` is exactly the one you configured, and never lists the other meta elements.
- Labeler never lists all storage keys and never makes a copy of all cookies. A browser gives a page's cookies to the extension as one combined string. Labeler scans that string for the name you configured, keeps only that value, and discards the rest.
- One exception to "only when the configuration applies": the older "rules" configuration format can use a cookie or storage value to *decide* whether a configuration applies. If you use that format, the key it names is read on pages where the configuration could apply.
- While a page that uses such a value is visible, Labeler checks the referenced keys and meta elements about once per second and listens for the page's storage events, so the indicator updates when the value changes. It stops checking when the tab is hidden.
- Labeler cannot read `HttpOnly` cookies. It does not request the browser's `cookies` permission.
- Values that are read are kept in memory for one evaluation and then discarded. They are not written to extension storage, logs or files.
- While a configuration form is open in the side panel, the editor displays the live values that variables have on the active tab (Tab Context), only when the draft triggers match the active tab's URL. These values are kept in memory only while the form is open and are discarded when the form closes. They are never written to extension storage, never logged and never sent anywhere else.
- In a lookup step, the editor can add the value a step receives on the active tab as a key of the lookup map ("Add current value"). This happens only when you click the button. The value is stored only when you then save the configuration. After that it is part of the configuration: it is stored, exported and shared like any other field, so check a configuration before you share it.

Apart from the `<meta>` elements and the page title that you configure, Labeler does not read page content such as page text or form contents. It does not read passwords, keystrokes, browsing history or bookmarks.

## What Labeler stores

| Data | Where | How long |
|---|---|---|
| **Your configurations** (the rules, triggers, extractions and indicator settings that you create or import) | `storage.local`: your browser's extension storage, on your device | Until you delete them or uninstall the extension |
| **Tab group IDs** that Labeler created, so it can manage them again later | `storage.session`: extension session storage, on your device | Until the browser is closed |

Configurations can contain whatever you type into them, such as host names, account IDs or lookup tables. Treat them as you would any other local settings file.

Labeler does **not** use the browser's synced storage (`storage.sync`), so your configurations are not copied to other devices through your browser account.

## Import and export

You can export your configurations to a JSON file and import them from one. This only happens when you choose to do it, and the file goes only where you save it or comes only from where you pick it. Labeler does not upload these files anywhere.

## Indicators shown by your browser

Labeler can change a tab's title and put tabs into named tab groups, using text from your configurations, which may include values extracted from the page. The browser itself shows and may store these titles, for example in your history or in saved tab groups if you use your browser's sync features. That storage is controlled by your browser's settings, not by Labeler.

## What Labeler does not do

- It makes no network requests and sends no data to the developer or any third party.
- It does not use analytics, crash reporting, telemetry or advertising.
- It does not sell, rent or share data, or use it for any purpose other than showing your indicators.
- It does not use data to determine creditworthiness or for lending.
- It does not download or run remote code. All code ships inside the extension package and can be inspected in the source repository.

## Permissions

| Permission | Why Labeler needs it |
|---|---|
| Access to all sites (`<all_urls>`) | You choose which sites to label, and those can be any site. The content script must be able to run on any page to check your triggers, and the extension reads the address of open tabs so the side panel and the tab indicators can show which configuration matches. In Firefox you can limit or revoke this access, and the side panel will ask for it again |
| `storage` | Saves your configurations locally (see "What Labeler stores") |
| `tabGroups` (Chrome, Edge) | Creates and names tab groups when a configuration uses a tab group indicator |
| `scripting` | Adds Labeler to tabs that were already open when you installed or updated the extension, so they do not need a reload |
| `sidePanel` (Chrome, Edge) | Shows the Labeler editor in the browser side panel |

## Limited Use

Labeler's use of information it receives follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including its Limited Use requirements. The same commitments apply in Firefox and Microsoft Edge.

## Deleting your data

- Delete a configuration in the side panel to remove it from storage.
- Uninstall the extension to remove all of its stored data from your browser.
- Session data (tab group IDs) is removed when you close the browser.

Labeler holds no copy of your data anywhere else, so there is nothing else to delete.

## Changes to this policy

If Labeler ever starts sending data off your device, for example a future optional feature to share configurations with a team, this policy will be updated **before** that version is released. Any such feature will be opt-in, and will be described here: what is sent, where it goes and how long it is kept. The "Last updated" date above shows when this policy last changed.

## Contact

Questions about this policy: email <privacy@getlabeler.com>.
To report a security problem privately, email <security@getlabeler.com> (see `SECURITY.md`).
