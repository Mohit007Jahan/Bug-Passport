# Bug Passport — Native Bridge & Event Contract

Bug Passport connects its React Native TypeScript UI (`src/`) to native Android diagnostic engines (`android/app/src/main/java/com/bugpassport/`) strictly through React Native's New Architecture **TurboModule** contract declared in `specs/NativeDiagnosticModule.ts`.

---

## 1. Design Rules at the Bridge Boundary

1. **No Raw Shell Strings**: No method accepts arbitrary shell command strings, file paths for shell redirection, or command arrays from JavaScript.
2. **Typed JSON Payloads**: Complex collections (`DeviceInfo`, `ShizukuStatus`, `DiagnosticCapability[]`, `InvestigationSession`, `LogEntry[]`, `CrashEvidence[]`, `RedactionPreview`, `ReportBundle`) are serialized deterministically in Kotlin (`org.json`) and decoded cleanly in `src/repositories/NativeDiagnosticRepository.ts`.
3. **UI-Thread Marshaling for System Activities**: Android intents and system services (`copyToClipboard`, `launchShareSheet`, `pickScreenshotFromUserJson`) are marshaled explicitly onto Android's main UI thread via `UiThreadUtil.runOnUiThread`.
4. **Lifecycle Recovery**: `NativeDiagnosticModule` implements `LifecycleEventListener`; `onHostResume()` triggers `shizukuManager.refreshOnHostResume()` so returning from the Shizuku authorization app updates status immediately without polling storms.

---

## 2. TurboModule API Reference (`NativeDiagnosticModule`)

### Device, Shizuku & Capabilities
| Method | Return | Description |
|---|---|---|
| `getDeviceInfoJson()` | `Promise<string>` | Returns `Build` hardware/OS fields, `ActivityManager.MemoryInfo`, and internal storage capacity. |
| `getShizukuStatusJson()` | `Promise<string>` | Probes `moe.shizuku.privileged.api`, binder ping, permission grant, UID (`0` / `2000` / `null`), and AIDL UserService bind status. |
| `requestShizukuPermission()` | `Promise<string>` | Requests runtime Shizuku permission via `Shizuku.requestPermission` with serialized mutex locking and resume recovery. |
| `reconnectShizuku()` | `Promise<string>` | Clears bind failure cooldown and attempts fresh `UserServiceArgs` binding. |
| `getCapabilityMatrixJson()` | `Promise<string>` | Evaluates all 7 diagnostic capabilities (`AVAILABLE`, `REQUIRES_SHIZUKU`, `UNAVAILABLE`, `RESTRICTED`). |
| `getInstalledPackagesJson(includeSystem)` | `Promise<string>` | Lists installed packages via cached `PackageInspector` (60s TTL, RRO overlay short-circuiting). |
| `openShizukuApp()` | `Promise<boolean>` | Launches `moe.shizuku.privileged.api` if installed. |

### Investigations & Live Logs
| Method | Return | Description |
|---|---|---|
| `getSessionsJson()` | `Promise<string>` | Returns all persisted investigation sessions ordered newest-first from Room SQLite. |
| `getSessionByIdJson(sessionId)` | `Promise<string \| null>` | Loads a single session record or `null`. |
| `startInvestigationJson(inputJson)` | `Promise<string>` | Validates explicit consent, starts `InvestigationForegroundService`, opens collectors, and returns active session JSON. |
| `stopInvestigationJson(sessionId)` | `Promise<string>` | Stops logcat collectors, persists final counts/summary, stops `InvestigationForegroundService` (`stopService`), returns completed session JSON. |
| `deleteInvestigation(sessionId)` | `Promise<void>` | Deletes a single session and associated records from Room SQLite. |
| `deleteAllInvestigations()` | `Promise<void>` | Clears all sessions, logs, crashes, timeline events, and annotations. |
| `getLogsForSessionJson(sessionId)` | `Promise<string>` | Returns bounded logs from the active ring buffer or persisted Room excerpt rows (`max 2000` persisted/session). |
| `clearVisibleLogs(sessionId)` | `Promise<void>` | Clears active visible ring buffer or stored log rows for the requested scope. |

### Crashes, Timeline & Annotations
| Method | Return | Description |
|---|---|---|
| `getCrashesForSessionJson(sessionId)` | `Promise<string>` | Returns structured crash records (`JAVA_EXCEPTION`, `ANR`, `NATIVE_CRASH`, `PROCESS_EXIT`) with `CONFIRMED` / `POSSIBLE` / `UNKNOWN` confidence. |
| `updateCrashAttributionJson(crashId, packageName)` | `Promise<string \| null>` | Applies user-confirmed manual package attribution to a crash record. |
| `getTimelineForSessionJson(sessionId)` | `Promise<string>` | Returns chronologically sorted milestones (`SESSION_STARTED`, `CRASH_DETECTED`, `SHIZUKU_DISCONNECTED`, `ANNOTATION_ADDED`, `SESSION_STOPPED`). |
| `getAnnotationsForSessionJson(sessionId)` | `Promise<string>` | Lists user observation notes and attached screenshot metadata. |
| `saveAnnotationJson(...)` | `Promise<string>` | Saves/updates an observation note + optional screenshot URI and emits a timeline milestone. |
| `deleteAnnotation(annotationId)` | `Promise<void>` | Deletes a single annotation and updates session `annotationCount`. |
| `pickScreenshotFromUserJson()` | `Promise<string \| null>` | Opens Android `ACTION_OPEN_DOCUMENT` (`image/*`) picker strictly on user action and returns content URI metadata. |

### Privacy, Redaction, Export & App State
| Method | Return | Description |
|---|---|---|
| `getRedactionConfigJson()` / `saveRedactionConfigJson(configJson)` | `Promise` | Loads/persists category toggles and custom terms encrypted via Android Keystore AES-256-GCM. |
| `previewRedactionJson(sessionId, configJson)` | `Promise<string>` | Builds the unredacted report once, runs `RedactionEngine`, and returns masked preview + replacement matches + truncated preview body. |
| `generateReportJson(sessionId, configJson)` | `Promise<string>` | Generates redacted structured `ReportBundle` JSON. |
| `exportReportJson(sessionId, format, includeScreenshots, configJson)` | `Promise<string>` | Writes `.txt`, `.json`, or `.zip` under app `exports/` directory and triggers Android `FileProvider` Share Sheet on UI thread. |
| `cancelExport()` | `Promise<void>` | Signals cancellation for an in-flight export operation. |
| `getRetentionSettingsJson()` / `saveRetentionSettingsJson(settingsJson)` | `Promise` | Reads/persists local retention days, log persistence, and export cache retention flags. |
| `runSelfDiagnosticsJson()` | `Promise<string>` | Executes live internal health checks (Room DB session count, Keystore AES-GCM readiness, Shizuku state, own-app logcat PID). |
| `getAppStateJson()` / `setOnboardingCompleted` / `setThemeMode` | `Promise` | Restores and persists onboarding completion, active session ID, and theme mode (`dark` / `light`). |
| `copyToClipboard(text)` | `void` | Copies text to `ClipboardManager` on Android main UI thread. |

---

## 3. Native-to-JS Events (`DeviceEventEmitter`)

| Event Name | Payload | Cadence / Trigger |
|---|---|---|
| `onLogBatch` | `{ sessionId, entries: LogEntry[] }` | Batched delivery during active investigations (`1500 ms` poll interval on Shizuku / sandbox stream). |
| `onSessionStateChanged` | `InvestigationSession` JSON | On start, batch persistence updates, warning additions, stop, or service termination. |
| `onShizukuStatusChanged` | `ShizukuStatus` JSON | When Shizuku binder attaches, detaches, permission changes, or `UserService` binds/disconnects. |
| `onTimelineEvent` | `TimelineEvent` JSON | When significant diagnostic milestones or annotations are appended. |
