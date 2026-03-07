# Labeler

**Labeler** is a browser extension that helps you quickly identify which **account, environment, or system** you’re currently using by applying clear visual labels directly on webpages.

It overlays configurable UI indicators—such as banners, badges, or borders—based on rule-based detection of site data like domains, paths, cookies, or storage values. This helps prevent costly mistakes like running production actions in the wrong environment.

Labeler is especially useful for developers, QA engineers, DevOps teams, and anyone who regularly switches between multiple environments or accounts.

---

## Features

- 🏷 **Visual Environment Labels**  
  Add banners, badges, borders, or other visual indicators to any webpage.

- ⚙️ **Rule-Based Detection**  
  Automatically apply labels using configurable rules based on:
  - Domain / hostname
  - URL path
  - Query parameters
  - Cookies
  - Local storage
  - Session storage

- 🎨 **Customizable Visual Indicators**  
  Configure how labels appear:
  - Top page banners (ex: `PRODUCTION`)
  - Corner badges
  - Page borders
  - Custom colors and styles  
  Multiple indicators can be applied simultaneously.

- 🧠 **UI Rule Builder**  
  Create and manage labeling rules directly inside the extension with an intuitive configuration interface.

- 🔄 **Import / Export Configuration**  
  Share rules with teammates or store them in version control using JSON configuration files.

- 👥 **Team-Friendly**  
  Standardize labeling rules across teams to reduce environment confusion.

---

## Example Use Cases

### Environment Awareness

Avoid running commands in the wrong environment.

| Environment | Visual Label |
|---|---|
| Production | 🔴 Red banner: `PRODUCTION` |
| Staging | 🟠 Orange banner: `STAGING` |
| Development | 🟢 Green banner: `DEV` |

---

### Multiple Account Identification

Quickly see which account you're using when managing multiple sessions.

Examples:

- `ADMIN ACCOUNT`
- `CUSTOMER TENANT`
- `INTERNAL SUPPORT USER`

---

### System or Region Indicators

Highlight different systems or deployments:

- `US-EAST`
- `EU-CLUSTER`
- `SANDBOX`

---

## Example Rule Logic

Labeler rules can match against multiple signals.

Example:

```
IF
hostname = "app.company.com"
AND cookie.account_type = "admin"

THEN
show banner "ADMIN"
color = purple
```

Another example:
```
IF
hostname = "prod.company.com"

THEN
show banner "PRODUCTION"
color = red
add page border 
```


---

## Configuration Sharing

Labeler supports exporting rules as JSON so they can be:

- shared with teammates
- committed to Git repositories
- versioned across teams
- imported into other browsers


---

## Installation

Install Labeler from the Chrome Web Store.

1. Open the Chrome Web Store
2. Search for **Labeler**
3. Click **Add to Chrome**
4. Open the extension and start creating rules

*(Web Store link coming soon)*

---

## Why Labeler?

When working across multiple environments and accounts, it’s easy to lose track of where you are.

Labeler adds **immediate visual context** to every page so you always know:

- which environment you’re in
- which account you're using
- which system you're operating on

Reducing mistakes and improving workflow safety.

---

## Roadmap Ideas

- Rule priority ordering
- Workspace/team configuration sync
- Tab title labeling
- Environment presets
- Rule testing / preview mode

---

# Tech Stack

- **Frontend**: React 19 with TypeScript
- **Build Tool**: Vite
- **Package Manager**: Bun
- **Linter**: ESLint
- **Extension Type**: Chrome/Chromium Extension (Manifest V3)
- **Compiler**: TypeScript 5.9

# Get Started

## To Run
`bun run dev`

## To Build 
`bun run build`

