# Bug Passport — Privacy & Security Model

## 1. Local-First Guarantees

Bug Passport operates **100% locally on the user's device**:
- **Zero Cloud Backend**: No remote server, no telemetry, no analytics SDKs, no Firebase, no third-party crash uploaders.
- **No Network Permissions Required for Diagnostics**: Core diagnostic collection, redaction, persistence, and report generation require zero network access.
- **No Secret Background Collection**: Investigations start only upon explicit user consent and display a persistent Android foreground notification while active.

## 2. Explicit Consent Before Collection

Before any investigation begins (`StartInvestigationScreen`), the user is presented with a consent summary detailing:
- Selected diagnostic sources (device info, system logcat via Shizuku or own-app logcat, crash evidence, package info).
- Whether Shizuku is active and what privilege level (Shell UID 2000 / Root UID 0 / None) will be used.
- Notice that logs may contain sensitive personal or authentication data.
- Configured local retention policy.
- How to stop collection immediately (in-app Stop button or notification action).

## 3. Data Storage, Encryption & Retention

- **Database**: Room (SQLite) stores structured investigation metadata, timeline events, parsed crash summaries, user annotations, and bounded evidence excerpts.
- **Encryption at Rest**: Sensitive stored configuration payloads (such as redaction category preferences and custom terms) are protected using **AES-256-GCM** with keys generated and stored inside **Android Keystore** (`KeyGenParameterSpec` with `PURPOSE_ENCRYPT | PURPOSE_DECRYPT`, `setRandomizedEncryptionRequired(true)`, 12-byte GCM IV generated internally by `cipher.iv`).
- **Bounded Raw Logs**: Raw logcat streams are kept in a bounded in-memory ring buffer (default max 5,000 lines) during an active session, with bounded SQLite session excerpts (`2,000` rows max per session). Complete raw device logs are **never** stored indefinitely by default.
- **User Retention Controls**:
  - Configurable auto-retention window (e.g., 7 days, 30 days, or manual only / disable auto-retention).
  - One-tap deletion of individual investigations.
  - One-tap "Delete All Investigations & Clear Logs".
  - Option to disable retaining generated export copies.

## 4. Redaction Engine

Before previewing or exporting a report, the Kotlin `RedactionEngine` scans text fields, stack traces, and log lines using conservative pattern detection:
- **Email addresses** -> `[REDACTED_EMAIL]`
- **Phone numbers** (conservative international/local formats) -> `[REDACTED_PHONE]`
- **IPv4 / IPv6 addresses** (excluding loopback/unspecified if configured) -> `[REDACTED_IP]`
- **Bearer / JWT / OAuth tokens & Authorization headers** -> `[REDACTED_TOKEN]`
- **API keys / Secrets** (`api_key=`, `secret=`, `x-api-key`, `AIza...`, `sk-...`, `ghp_...`) -> `[REDACTED_API_KEY]`
- **Password-like key-value pairs** (`password=`, `passwd=`, `pwd=`) -> `[REDACTED_PASSWORD]`
- **Session / Cookie identifiers** (`JSESSIONID`, `session_id`, `Cookie:`) -> `[REDACTED_SESSION]`
- **Usernames / Personal file paths** (`/storage/emulated/0/...`, `/Users/...`, `user=`) -> `[REDACTED_PATH]` / `[REDACTED_USER]`

### Redaction Transparency & Limitations
- Users can toggle each redaction category, inspect every detected match before export, apply manual redactions, or exclude specific log entries/fields.
- **Honest Disclaimer**: Automated regex/heuristic redaction **cannot guarantee 100% anonymization**. Bug Passport displays a prominent warning prior to export reminding users to manually review the preview before sharing externally.

## 5. Shizuku Privileged Boundary Security

- **No Arbitrary Shell Execution**: JavaScript cannot pass shell commands or command strings to native code.
- **Native `DiagnosticCommandRegistry`**: Only predefined, allowlisted command IDs (e.g., `LOGCAT_STREAM`, `LOGCAT_CRASH_DUMP`, `DUMPSYS_DROPBOX_CRASH`, `GETPROP_SAFE`) can be invoked.
- **Argument Validation**: Package names, buffer names, and numeric limits are strictly validated against safe character sets (no shell metacharacters `; | & $ \` > <`).
- **Resource Limits**: Every command enforces strict execution timeout (e.g., 10s for one-shot dumps) and Binder-safe output byte caps (`192 KB` max for `UserService` IPC).
- **Binder Isolation**: Shizuku `IBinder` and `IPrivilegeDiagService` references stay strictly inside the Kotlin layer.
