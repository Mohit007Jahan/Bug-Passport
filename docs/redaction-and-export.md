# Bug Passport — Redaction Engine & Export Pipeline

## 1. Automated Redaction Engine (`RedactionEngine.kt`)

Every report preview and exported artifact is processed locally through `com.bugpassport.security.RedactionEngine` prior to rendering or writing to disk.

### Supported Redaction Categories
| Category Key | UI Label | Replacement Token | Scope |
|---|---|---|---|
| `BEARER_TOKEN` | Bearer / Auth Tokens | `[REDACTED_TOKEN]` | `Authorization: Bearer ...`, JWT-shaped triples (`xxx.yyy.zzz`), OAuth bearer strings |
| `API_KEY` | API Keys & Secrets | `[REDACTED_API_KEY]` | Keyed parameters (`api_key=`, `x-api-key`, `secret=`), Google/OpenAI/GitHub token prefixes (`AIza...`, `sk-...`, `ghp_...`) |
| `PASSWORD` | Password Key-Value Pairs | `[REDACTED_PASSWORD]` | `password=`, `passwd=`, `pwd=` query/log assignments |
| `EMAIL` | Email Addresses | `[REDACTED_EMAIL]` | RFC-like email strings |
| `PHONE` | Phone Numbers | `[REDACTED_PHONE]` | Conservative international and multi-digit phone patterns |
| `IP_ADDRESS` | IP Addresses | `[REDACTED_IP]` | IPv4 and IPv6 addresses (excluding safe/non-identifying patterns where applicable) |
| `SESSION_COOKIE` | Session / Cookie IDs | `[REDACTED_SESSION]` | `Cookie:`, `Set-Cookie:`, `JSESSIONID=`, `session_id=` |
| `FILE_PATH` | Personal File Paths | `[REDACTED_PATH]` / `[REDACTED_USER]` | `/storage/emulated/0/...`, `/Users/...`, `user=` |
| `CUSTOM_TERM` | Custom User Terms | `[REDACTED_CUSTOM]` | Exact case-insensitive matches for user-configured sensitive strings |

### Preview Without Double-Redaction
When `NativeDiagnosticModule.previewRedactionJson()` runs:
1. `ReportGenerator` produces the structured baseline text **without** pre-redacting.
2. `RedactionEngine.redactText()` runs a single pass against that text using the requested `RedactionConfig`.
3. Each finding records its category, original character length, and masked preview (`QA***om (len 29)`) accurately without collapsing previously redacted placeholders.

### Encrypted Configuration Storage (`KeystoreCryptoHelper.kt`)
- User redaction toggles and custom terms are serialized by `PrivacySettingsStore` and encrypted with a 256-bit `AES/GCM/NoPadding` key stored in `AndroidKeyStore` (`bug_passport_local_aes_key`, `setRandomizedEncryptionRequired(true)`).
- `Cipher.init(Cipher.ENCRYPT_MODE, key)` delegates IV generation to Android Keystore (`cipher.iv`, 12 bytes) and prepends the IV to the Base64-encoded ciphertext.

---

## 2. Report Structure (`ReportGenerator.kt`)

Generated bug reports separate sections cleanly so developers know what was supplied by the tester versus directly collected from the OS:

1. **Header Metadata**: Title, Report ID, Session ID, Creation Timestamp, Device Model, Android Version/API, App Version, Shizuku Status, Active Capabilities.
2. **`[USER-PROVIDED INFORMATION]`**: Target package, problem description, reproduction steps, and timestamped user annotations (with optional screenshot references).
3. **`[AUTOMATICALLY GENERATED SUMMARY]`**: Total bounded logs, error count, and crash count.
4. **`[DIRECTLY COLLECTED EVIDENCE]`**: Chronological timeline, structured crash/ANR findings (including confidence score and stack excerpts), and up to `500` recent diagnostic log lines.

---

## 3. Export Formats (`ReportExporter.kt`)

Export always requires explicit user confirmation (`I have reviewed the redacted preview and approve exporting this file locally`) on `ExportScreen.tsx`.

| Format | Extension | Contents |
|---|---|---|
| **Plain-Text Report** | `.txt` | Human-readable redacted bug report formatted for GitHub issues, Jira tickets, and email. |
| **Structured JSON** | `.json` | Machine-readable bundle containing session metadata, device telemetry, timeline array, crash array, annotations, redaction findings count, and bounded redacted logs. |
| **ZIP Evidence Package** | `.zip` | Archive (`bug-passport-<SESSION_ID>.zip`) bundling `report.txt`, `report.json`, `logs.txt`, `manifest.json`, and any user-selected screenshot attachments copied cleanly from their `content://` URIs. |

Exported files are written inside app-private storage (`filesDir/exports/`), exposed via `FileProvider` (`${applicationId}.fileprovider`), and launched with Android's native `Intent.ACTION_CHOOSER` Share Sheet (`FLAG_GRANT_READ_URI_PERMISSION`).
