# Specification: 05.3 - Git Integration ("Labels as Code")

## 1. Functional Requirements
1. **Remote Repository Subscription**: Allows teams to configure a remote Git repository URL (e.g. GitHub raw file URL or API endpoint) containing centralized environment label rules.
2. **Periodic Synchronization**: Automatically checks for remote rule updates using background alarms at a configurable interval (e.g., every 60 minutes) and upon browser startup.
3. **Bandwidth Optimization**: Uses conditional HTTP requests (`ETag` and `If-None-Match`) to eliminate unnecessary data downloads when remote files are unchanged (`304 Not Modified`).
4. **Offline Resilience**: If the remote server or network is unavailable, existing local rules must remain active without interruption.

---

## 2. Local Sync Settings Schema (JSON)

> **Boundary Note:** Sync settings live in local extension settings and are **never** embedded inside the portable `ConfigurationFile` envelope (`specs/05-configuration/json-schema/spec.md`).

```json
{
  "sync": {
    "provider": "raw_url",
    "url": "https://raw.githubusercontent.com/org/labels/main/labeler.json",
    "autoSync": true,
    "syncIntervalMinutes": 60,
    "lastSyncedAt": "2026-11-15T14:00:00Z",
    "etag": "\"a1b2c3d4\""
  }
}
```

### JSON Compatibility Contract
- `provider` can be `"raw_url"` or `"github"`.
- `syncIntervalMinutes` must be an integer >= 5. Defaults to `60`.
- `autoSync` defaults to `true`.

---

## 3. Acceptance Criteria & Validation

```gherkin
@configuration @git
Feature: Team Git Remote Synchronization
  As a team member
  I want my extension to sync rules from our company's Git repository
  So that I always have the latest, team-approved environment labels

  Scenario: Successful remote sync when changes are available
    Given a configured remote repository sync URL "https://raw.githubusercontent.com/org/labels/main/labeler.json"
    And the remote endpoint responds with 200 OK and updated JSON with 6 rules
    When the scheduled sync alarm triggers
    Then the extension should download and validate the new JSON
    And storage should be updated to contain all 6 rules
    And a notification should indicate "Synced 6 rules from repository"

  Scenario: Remote sync when no changes have occurred
    Given the extension has cached ETag "v1.2.3"
    When the sync service sends a conditional GET request with "If-None-Match: v1.2.3"
    And the remote server returns 304 Not Modified
    Then no changes should be written to storage
    And network bandwidth consumption is minimized

  Scenario: Remote server offline or network error
    Given the remote repository is temporarily unreachable (HTTP 503)
    When a sync occurs
    Then existing local rules should remain active
    And an offline badge or sync warning icon should appear in the side panel UI
```
