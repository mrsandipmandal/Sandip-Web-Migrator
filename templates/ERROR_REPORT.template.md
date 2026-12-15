# Migration Error Report — Self-Healing Limit Reached

- **Project:** `{{PROJECT_NAME}}`
- **Blocked Module:** `{{MODULE_NAME}}` (Priority: `{{PRIORITY}}`)
- **Retry Count:** `{{RETRY_COUNT}} / 5`
- **E2E Spec:** `{{E2E_SPEC}}`
- **Target URL:** `{{TARGET_URL}}`
- **Timestamp:** `{{TIMESTAMP}}`

---

## 1. Summary of Failure

Describe the exact assertion or behavior failing in the target application compared to the legacy baseline.

## 2. Diagnostic Evidence

### Failing Test Output
```text
{{PLAYWRIGHT_ERROR_OUTPUT}}
```

### Browser Console & Network Errors
```text
{{CONSOLE_AND_NETWORK_ERRORS}}
```

### Target Server Logs
```text
{{SERVER_LOGS}}
```

## 3. Attempted Fixes (Retries 1–5)

| Attempt | Hypothesis | Files Modified | Outcome |
| :--- | :--- | :--- | :--- |
| 1 | ... | ... | Failed: ... |
| 2 | ... | ... | Failed: ... |
| 3 | ... | ... | Failed: ... |
| 4 | ... | ... | Failed: ... |
| 5 | ... | ... | Failed: ... |

## 4. Recommended Next Steps for Human Reviewer

1. Inspect the Playwright trace at `test-results/` for the failing test.
2. Review the diff since `last_checkpoint_commit` (`{{LAST_CHECKPOINT_COMMIT}}`).
3. Resolve the underlying discrepancy and reset `retry_count` to `0` and `status` to `in_progress` in `migration_state.json` to resume.
