# Security Policy

Labeler runs on every website you visit and can read cookies and web storage values that your configurations reference. We take security problems in it seriously and appreciate reports that help keep its users safe.

## Supported versions

Only the latest released version of Labeler gets security fixes. Store installs update automatically. If you load the extension unpacked, update to the latest release or `main`.

| Version | Supported |
|---|---|
| Latest release | Yes |
| Older releases | No |

## Reporting a vulnerability

**Do not open a public issue, discussion or pull request for a security problem.**

Report it privately through GitHub:

1. Go to the repository's **Security** tab.
2. Select **Report a vulnerability**.
3. Fill in the form.

This uses [GitHub private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability). Only the maintainers can see the report.

If the form is not available, open a public issue that says only that you have a security report and need a private contact. Do not include any details in it.

### What to include

- A description of the problem and its impact
- The Labeler version and the browser and version
- Steps to reproduce, including a sample configuration (JSON export) and a test page if needed
- A proof of concept, if you have one
- Any fix you suggest

Use test sites and test data only. Do not include real cookies, tokens or personal data in the report.

## What to expect

Labeler is maintained by one person, so these are targets, not guarantees:

| Step | Target |
|---|---|
| Acknowledge your report | Within 7 days |
| Confirm the problem and assess severity | Within 14 days |
| Release a fix for a confirmed problem | Within 90 days, sooner for severe problems |

We will keep you updated while we work on the problem. Once a fix is released, we will publish a GitHub security advisory and credit you, unless you ask us not to. Please keep the problem private until the fix is released or 90 days have passed, whichever comes first. If you need a different timeline, tell us in the report.

## Scope

### In scope

Problems in this repository and in the extension packages published from it, for example:

- **Data exposure:** cookie, web storage or page values that are read beyond what a configuration references, kept longer than one evaluation, or sent anywhere. Labeler is designed to make no network requests; see [PRIVACY.md](./PRIVACY.md).
- **Injection into the host page:** script or HTML injection through indicator text, tab titles, tab group names, extracted values or imported configurations
- **Cross-site leaks:** a page that can read Labeler's configurations, read values from another site, or detect configurations it should not know about
- **Malicious configuration files:** an imported JSON file that runs code, escapes validation, breaks the extension, or affects pages other than the ones its triggers match
- **Denial of service on the host page:** patterns, values or configurations that hang or crash the page. User-supplied regular expressions run on a linear-time engine (`re2js`), so a pattern that bypasses it is in scope
- **Permission misuse:** any way to use Labeler's permissions (`<all_urls>`, `tabs`, `tabGroups`, `scripting`) from a web page or another extension
- **Build and release:** problems in the build or release pipeline, or in dependencies as Labeler uses them

### Out of scope

- Attacks that need an attacker to already control your browser, operating system, or other extensions with equal or greater permissions
- Social engineering that gets a user to import a configuration whose triggers and actions are visible and do only what they appear to do
- A website that reads or changes its own cookies or storage. Labeler shows what the page contains; it does not protect a page from itself
- Indicators that are hidden or covered by a page's own styling, with no security impact
- Vulnerabilities in a dependency with no demonstrated impact on Labeler
- Missing hardening with no demonstrated impact, such as an absent header on the repository's web pages
- Reports from automated scanners without a working proof of concept

## Safe harbor

We will not take legal action against, or ask anyone to take legal action against, people who:

- make a good-faith effort to follow this policy,
- test only against their own browsers, accounts and test sites,
- avoid privacy violations, data destruction and service disruption, and
- give us reasonable time to fix the problem before they disclose it.

If you are unsure whether your testing is allowed, ask first through a private report.
