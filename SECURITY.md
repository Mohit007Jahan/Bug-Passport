# Security Policy — Bug Passport

## Security Architecture & Guarantees

Bug Passport is engineered around a strict **local-first, zero-telemetry** threat model. Because debugging utilities inspect sensitive device state and logs, the codebase enforces defense-in-depth at every boundary.

### 1. Zero Network & Zero Telemetry Guarantee
- No analytics SDKs, crash uploaders, remote logging endpoints, or update beacons exist anywhere in the codebase.
- All diagnostic processing—log parsing, crash heuristic classification, redaction, Room SQLite persistence, and `.txt`/`.json`/`.zip` report generation—executes locally on-device.

### 2. Shizuku Privileged Boundary (`DiagnosticCommandRegistry`)
- **Isolated Process**: Elevated commands execute inside `PrivilegeDiagUserService` (`:shizuku_diag`), spawned directly by the Shizuku service over Binder IPC (`IPrivilegeDiagService.aidl`).
- **No Shell Execution**: JavaScript cannot construct or pass arbitrary command strings. `PrivilegeDiagUserService` never spawns `sh -c`. Every command is dispatched through `DiagnosticCommandRegistry` by strict `DiagnosticCommandId` enum:
  - `LOGCAT_SNAPSHOT` (allowed buffers: `main`, `system`, `crash`, `events`; line limit `1..2000`; validated integer PID & `-T` cursor)
  - `LOGCAT_CRASH_DUMP` (`1..1000` lines; optional `-T` cursor)
  - `DUMPSYS_DROPBOX_PRINT` (strict allowlist: `data_app_crash`, `data_app_anr`, `system_app_crash`, `system_app_anr`, `SYSTEM_TOMBSTONE`)
  - `DUMPSYS_ACTIVITY_PROCESSES` (package filter strictly validated against `^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$`)
  - `GETPROP_DIAGNOSTIC` (read-only fingerprint)
  - `DMESG_TAIL` (explicitly guarded by `Process.myUid() == 0`)
- **Resource & Binder Protections**:
  - Commands run via `ProcessBuilder` with enforced execution timeouts and Binder-safe output byte caps (`192 KB` `BINDER_SAFE_MAX_BYTES`) to prevent `TransactionTooLargeException`.

### 3. Encryption at Rest (`KeystoreCryptoHelper` & `PrivacySettingsStore`)
- Sensitive redaction settings and user-defined custom redaction terms are encrypted at rest using **AES-256-GCM** keys stored in **Android Keystore** (`KeyProperties.KEY_ALGORITHM_AES`, `BLOCK_MODE_GCM`, `ENCRYPTION_PADDING_NONE`, 256-bit key, `setRandomizedEncryptionRequired(true)`).
- During encryption (`Cipher.ENCRYPT_MODE`), Android Keystore generates the unique 12-byte GCM IV internally (`cipher.iv`), which is prepended to the ciphertext for decryption (`GCMParameterSpec(128, iv)`).
- Diagnostic logs in active sessions are bounded in memory (`5,000` entries via `LogRingBuffer`) and bounded per session in SQLite (`2,000` rows max via `RoomSessionStore`), with user-configurable retention and one-tap deletion.

### 4. Automated Redaction Engine & Honest Caveat
- `RedactionEngine` runs prior to preview and export across metadata, log excerpts, crash traces, timeline descriptions, and user annotations.
- Supported rules: Bearer/JWT tokens, API keys & secrets, password key-value pairs, email addresses, phone numbers, IP addresses, session/cookie IDs, personal file paths, and custom user terms.
- **Transparency Warning**: Regex and heuristic redaction cannot guarantee 100% anonymization of custom application logs. The UI enforces a review disclaimer and confirmation switch on `ExportScreen` before generating an exportable file.

### 5. Safe File Sharing (`FileProvider` & ZIP Exports)
- Exported files (`.txt`, `.json`, `.zip`) are written inside app-private storage (`exports/`) using sanitized session identifiers and shared via `androidx.core.content.FileProvider` (`${applicationId}.fileprovider`) with `FLAG_GRANT_READ_URI_PERMISSION`.

---

## Supported Versions

| Version | Security Updates |
|---|---|
| `1.0.x` | Supported |

---

## Reporting a Vulnerability

If you discover a security issue—such as a command-injection vector in `DiagnosticCommandRegistry`, a path-traversal issue in `ReportExporter`, a Keystore encryption flaw, or unintended sensitive data leakage:

1. **Do not** disclose exploit details in a public GitHub issue.
2. Open a **GitHub Security Advisory** (Private vulnerability reporting under the repository's **Security** tab) or contact the repository maintainers privately.
3. Include affected commit/version, reproduction steps, Android API level, and whether Shizuku elevation was active.
