# Specification: 02.6 - Page Title Extraction

## 1. Functional Requirements

1. **Purpose**: Some sites put the human-readable name of the current project or account **only** in the page title. The URL and the cookies hold only an ID. Examples:
   - Google Cloud console: `<Page> – <Project name> – Google Cloud console` (en dashes). The URL has only the project ID.
   - Stripe dashboard: `<Page> – <account name> – Stripe [Test]` (en dashes). The URL and the cookies have only `acct_<id>`.
   - AWS console: `<Page> | <Service> | <region>`. Global services show `Global` instead of a region.
   - Azure portal: `<Blade or resource name> - Microsoft Azure` (hyphen).

   A `title` extraction reads this title, so a rule can show the name without a `lookup` that the user keeps by hand.
2. **The Page's Own Title**: The value is the title that the **page** set, as `document.title` returns it (ASCII whitespace removed at the ends and collapsed inside, the same form that `specs/04-action/tab-title/spec.md` rule 2 uses).
   - The value never contains text from a `browser-tab` action (`specs/04-action/tab-title/spec.md`). With a `prefix`, `suffix` or `replace` action applied to the tab, the extraction gives the title that the page had before Labeler changed it.
   - When the page changes its title after Labeler applied a `browser-tab` action (for example with client-side navigation), the value is the page's new title, without the label.
   - So a rule can never read its own output. An extraction that feeds a `browser-tab` action of the same configuration does not cause a loop, and the label does not stack.
   - When the page clears its title under a label, the page's title is missing. A later evaluation never brings back a title that the page removed.
   - **Known limit:** when the page builds its new title from the labelled title (for example `"(3) " + document.title`), Labeler cannot tell its label from the page's text, and the label becomes part of the page's title. A capture pattern that matches only the page's part of the title avoids this.
3. **Missing and Empty Title**: When the page has no title, or its title is empty after whitespace is collapsed, the value is **missing** and `defaultValue` applies.
   - This differs from the empty-string rule of `specs/02-extract/spec.md` rule 5 on purpose. A browser shows the URL when the title is empty, so an empty title holds no name. A `<title>` element that Labeler created for a `browser-tab` action is never read as the page's title.
4. **Capture**: The optional `capture: { pattern, group? }` (`specs/02-extract/spec.md` rule 7) is applied to the title. It is the normal way to use a `title` extraction, because a title holds more than the name. No match, a missing or unmatched group, or an invalid pattern makes the value missing, so `defaultValue` applies.
   - A site can show a generic title first (for example `Loading…`) and the real title later. A capture that does not match the generic title gives `defaultValue` until the real title comes, and then the value from the real title (rule 6).
5. **No Key, No JSON Path**: A page has one title, so a `title` extraction has no `key`, no `attribute` and no `jsonPath`.
6. **Live Values**: The page title is a watched value (`specs/02-extract/live-values/spec.md`) while the applied configuration has a `title` extraction.
   - Labeler finds title changes with the title observer that the `browser-tab` action already uses (`specs/04-action/tab-title/spec.md` rule 2). A title change runs one live check at once. No timer runs only for the title.
   - The observer also sees a title that the page sets when it has no `<title>` element yet, and a `<title>` element that the page replaces (for example when it replaces the head).
   - Labeler's own title writes never run a check.
   - A title change runs a check also while the tab is hidden, because the tab strip shows the title while the page is hidden. The check costs one read.
   - As for every live value, only a different value runs a full evaluation (`specs/02-extract/live-values/spec.md` rule 4). When the title changes but the captured part stays the same, nothing is drawn again.
7. **Scoped Reads**: The extension reads the page title for an extraction only when a configuration with a matching trigger has a `title` extraction (`specs/02-extract/spec.md` rule 6).
8. **Permission Boundaries**: The content script reads the title of the page that it already has access to. Title extraction adds no permission to the manifest, adds no script to the page's main world and does not change the page DOM to read the title.
9. **Privacy**: A title can hold personal data (a name, an e-mail address, a document name). A log message about a title extraction never includes the title or the value. It names the target variable, as the other extraction types do.
10. **Localized Titles**: Sites translate their titles. A capture pattern written for English titles can fail in another language and then gives `defaultValue`. The user documentation says so.
11. **Fail Gracefully**: A read that throws counts as a missing value, so `defaultValue` applies. A read never throws into the page.
12. **Side Panel**:
    - The extraction editor offers the source **Page title** (`<option value="title">`) in the source select (`extraction-row-source-<index>`).
    - For this source the editor shows the **Pattern** field (`extraction-row-pattern-<index>`) with its help text (`extraction-row-pattern-help-<index>`), the target variable and the default value. It shows no key, attribute or JSON Path field.
    - The help text under the source says: `Reads the page's own title, without Labeler's tab label. Use a pattern to keep a part of it.` (`extraction-row-title-help-<index>`).
    - The Tab Context (`specs/06-user-interface/tab-context/spec.md`) shows the current value of the variable. For a missing value, the reason is `The page has no title.` or `The pattern does not match the page title.`.

---

## 2. Configuration Schema (JSON)

Title extractions are items in the configuration's `extractions` array:

```json
{
  "extractions": [
    {
      "id": "ext-project",
      "type": "title",
      "capture": {
        "pattern": "– (.+?) – Google Cloud console$",
        "group": 1
      },
      "defaultValue": "unknown project",
      "targetVariable": "PROJECT"
    },
    {
      "type": "title",
      "capture": { "pattern": "^[^|]+\\| [^|]+\\| (?<region>.+)$", "group": "region" },
      "targetVariable": "REGION"
    },
    {
      "type": "title",
      "targetVariable": "PAGE_TITLE"
    }
  ]
}
```

### JSON Compatibility Contract
- `type` must be `"title"`.
- `id` (`/\S/`), `capture` (`{ pattern: /\S/, group? }`), and `defaultValue` are optional.
- `targetVariable` is required, unique per configuration, and matches `^[a-zA-Z][a-zA-Z0-9_]*$`.
- No other fields. `key`, `attribute`, `jsonPath` and `part` are rejected (strict object).

---

## 3. Acceptance Criteria & Validation

```gherkin
@extractor @title
Feature: Page Title Extraction
  As a rule creator
  I want to read a name that the site puts only in the page title
  So that I can show the project or account name without a lookup that I keep by hand

  Scenario: Read the GCP project name from the title
    Given the page title is "IAM & Admin – Payments Prod – Google Cloud console"
    When a title extractor with capture pattern "– (.+?) – Google Cloud console$" reads into "PROJECT"
    Then the variable "PROJECT" should equal "Payments Prod"

  Scenario: Banner shows the project name on a mock GCP page
    Given a configuration for "gcp.labeler.test" with a title extraction into "PROJECT" with capture pattern "– (.+?) – Google Cloud console$"
    And a banner action with text "project: {{$PROJECT}}"
    And the page title is "Dashboard – Payments Prod – Google Cloud console"
    When the user opens the page
    Then the banner shows "project: Payments Prod"

  Scenario: Named capture group
    Given the page title is "Dashboard | EC2 | eu-west-1"
    When a title extractor with capture pattern "^[^|]+\| [^|]+\| (?<region>.+)$" and group "region" reads into "REGION"
    Then the variable "REGION" should equal "eu-west-1"

  Scenario: Whole title without a capture
    Given the page title is "  Home   –  Acme  "
    When a title extractor reads into "PAGE_TITLE"
    Then the variable "PAGE_TITLE" should equal "Home – Acme"

  Scenario: Non-ASCII spaces stay part of the title
    Given the page title is "Home – Acme"
    When a title extractor reads into "PAGE_TITLE"
    Then the variable "PAGE_TITLE" should equal "Home – Acme"

  Scenario: Page without a title applies the default
    Given the page has no title element
    When a title extractor reads into "PAGE_TITLE" with defaultValue "untitled"
    Then the variable "PAGE_TITLE" should equal "untitled"

  Scenario: Empty title is missing
    Given the page title is "   "
    When a title extractor reads into "PAGE_TITLE"
    Then the variable "PAGE_TITLE" should not be defined

  Scenario: Generic title gives the default until the real title comes
    Given the page title is "Loading…"
    And a title extractor with capture pattern "– (.+?) – Stripe" reads into "ACCOUNT" with defaultValue "unknown"
    And a banner action with text "account: {{$ACCOUNT}}"
    And the banner shows "account: unknown"
    When the page sets its title to "Home – Acme Inc – Stripe [Test]"
    Then the banner should show "account: Acme Inc" within 3 s

  Scenario: Invalid capture pattern applies the default at runtime
    Given the page title is "Home – Acme"
    When a title extractor with capture pattern "(" reads into "NAME" with defaultValue "unknown"
    Then the variable "NAME" should equal "unknown"
    And no error should reach the page

  @tab-title
  Scenario: A prefix label never reaches the extracted value
    Given a configuration for "gcp.labeler.test" with a title extraction into "PAGE_TITLE"
    And a browser-tab action with mode "prefix" and text "[PROD]"
    And the page title is "Dashboard – Payments Prod – Google Cloud console"
    When the user opens the page
    Then the tab title should be "[PROD] Dashboard – Payments Prod – Google Cloud console"
    And the variable "PAGE_TITLE" should equal "Dashboard – Payments Prod – Google Cloud console"

  @tab-title
  Scenario: A suffix or replace label never reaches the extracted value
    Given a configuration with a title extraction into "PAGE_TITLE" and a browser-tab action with mode "<mode>" and text "[PROD]"
    And the page title is "Home"
    When the user opens the page
    Then the variable "PAGE_TITLE" should equal "Home"

    Examples:
      | mode    |
      | suffix  |
      | replace |

  @tab-title
  Scenario: A label made from the title does not stack or loop
    Given a configuration with a title extraction into "PROJECT" with capture pattern "– (.+?) – Google Cloud console$"
    And a browser-tab action with mode "prefix" and text "[{{$PROJECT}}]"
    And the page title is "Dashboard – Payments Prod – Google Cloud console"
    When the user opens the page
    And 3 s pass
    Then the tab title should be "[Payments Prod] Dashboard – Payments Prod – Google Cloud console"
    And the page should have been evaluated once

  @tab-title @live-values
  Scenario: The page clears its title under a label
    Given a configuration with a title extraction into "PROJECT" with capture pattern "– (.+?) – Google Cloud console$" and defaultValue "unknown"
    And a browser-tab action with mode "prefix" and text "[{{$PROJECT}}]"
    And the tab title is "[Payments Prod] Dashboard – Payments Prod – Google Cloud console"
    When the page sets its title to ""
    Then the variable "PROJECT" should equal "unknown" within 3 s
    And the tab title should be "[unknown]"
    And the tab title should not contain "Payments Prod" after 3 s

  @tab-title @live-values
  Scenario: Page title change under a label
    Given a configuration with a title extraction into "PROJECT" with capture pattern "– (.+?) – Google Cloud console$"
    And a browser-tab action with mode "prefix" and text "[{{$PROJECT}}]"
    And the tab title is "[Payments Prod] Dashboard – Payments Prod – Google Cloud console"
    When the page sets its title to "Dashboard – Payments Dev – Google Cloud console" without a reload
    Then the tab title should be "[Payments Dev] Dashboard – Payments Dev – Google Cloud console" within 3 s
    And the variable "PROJECT" should equal "Payments Dev"

  @live-values
  Scenario: Client-side title change updates the label without a reload
    Given the banner shows "project: Payments Prod"
    When the page sets its title to "Dashboard – Payments Dev – Google Cloud console" without a reload
    Then the banner should show "project: Payments Dev" within 3 s
    And the page should not navigate or reload

  @live-values
  Scenario: The page replaces its title element
    Given the banner shows "project: Payments Prod"
    When the page replaces its <title> element with one whose text is "Dashboard – Payments Dev – Google Cloud console"
    Then the banner should show "project: Payments Dev" within 3 s

  @live-values
  Scenario: A title change that keeps the captured part draws nothing again
    Given the banner shows "project: Payments Prod"
    When the page sets its title to "IAM & Admin – Payments Prod – Google Cloud console"
    Then the banner element should not be drawn again

  @live-values
  Scenario: No timer for the title alone
    Given the applied configuration has a title extraction and no cookie, storage, or meta extraction
    Then no check timer should run

  @key-scoped
  Scenario: No title read without a title extraction
    Given no matching configuration has a title extraction
    When the page sets its title
    Then no live check should run

  Scenario: Validation rejects fields from other types
    Given a title extraction with "key": "x"
    When Layer 1 validation runs
    Then validation must fail with an unknown property error

  Scenario: No log message contains the title
    Given the page title is "Home – jane.doe@example.com – Acme"
    And a title extractor with capture pattern "(" reads into "NAME"
    When the page is evaluated
    Then no log message should contain "jane.doe@example.com"

  @side-panel
  Scenario: The editor offers Page title with a pattern field
    Given the configuration form is open
    When the user selects "Page title" in "extraction-row-source-0"
    Then "extraction-row-pattern-0" should be visible
    And "extraction-row-title-help-0" should be visible
    And no key, attribute, or JSON Path field should be visible

  @side-panel
  Scenario: The Tab Context shows the current title value
    Given the active tab title is "Dashboard – Payments Prod – Google Cloud console"
    And the draft has a title extraction into "PROJECT" with capture pattern "– (.+?) – Google Cloud console$"
    When the Tab Context is ready
    Then it shows "PROJECT" with the value "Payments Prod"

  Scenario: No new permission
    Given the extension is built
    Then the manifest declares no permission that it did not declare before title extraction
```
