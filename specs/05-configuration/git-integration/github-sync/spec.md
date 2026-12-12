# Specification: 05.3.1 - GitHub API Sync & Pull Request Integration

## 1. Functional Requirements
1. **Private Repository Access**: Authenticates against the GitHub REST API using Personal Access Tokens (PAT) to read rule files stored in private organizational repositories.
2. **Repository & Branch Targeting**: Allows specifying repository owner, repository name, branch (e.g. `main`), and the specific path to the configuration file (e.g. `.github/labeler.json`).
3. **Bi-Directional Pull Request Workflow**:
   - Authorized users can propose rule changes directly from the extension side panel.
   - The extension creates a feature branch via GitHub API, commits the modified JSON, and opens a Pull Request with an auto-generated diff summary.
4. **Secure Token Storage**: Personal access tokens must be stored strictly in local browser extension storage and never leaked or transmitted to third-party services.

---

## 2. Local Sync Settings Schema (JSON)

> **Boundary Note:** GitHub sync settings and tokens live in local extension settings and are **never** embedded inside the portable `ConfigurationFile` envelope (`specs/05-configuration/json-schema/spec.md`).

```json
{
  "sync": {
    "provider": "github",
    "github": {
      "owner": "acme-corp",
      "repo": "cloud-infrastructure",
      "branch": "main",
      "path": "config/labeler.json",
      "enablePullRequests": true
    },
    "autoSync": true,
    "syncIntervalMinutes": 30
  }
}
```

### JSON Compatibility Contract
- The `github` configuration block is required when `provider` is `"github"`.
- `path` defaults to `"labeler.json"` if omitted.
- `enablePullRequests` defaults to `false`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration @git @github
Feature: GitHub API Sync and Pull Request Creation
  As an engineering team lead
  I want direct GitHub API integration with our private repository
  So that rule modifications can be submitted as Pull Requests for peer review

  Scenario: Authenticate and pull rules from private GitHub repository
    Given a configured GitHub connection:
      | Property | Value                         |
      | Owner    | acme-corp                     |
      | Repo     | cloud-infrastructure          |
      | Branch   | main                          |
      | Path     | config/labeler.json           |
      | Token    | ghp_validToken1234567890      |
    When the user clicks "Sync with GitHub"
    Then the extension should query the GitHub repository contents API
    And decode the Base64 JSON content
    And update the active rules in extension storage
    And show sync status "Up to date with acme-corp/cloud-infrastructure:main"

  Scenario: Propose rule update via GitHub Pull Request
    Given an authenticated GitHub connection with write permissions
    When the user edits rule "Staging Banner" in the side panel
    And selects "Create GitHub Pull Request"
    Then a new branch "labeler/update-staging-banner" should be created via GitHub API
    And the updated "config/labeler.json" should be committed to the branch
    And a Pull Request titled "Update Labeler Rule: Staging Banner" should be opened
    And the user should be shown a link to the created Pull Request
```
