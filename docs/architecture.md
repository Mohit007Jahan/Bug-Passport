# Bug Passport — System Architecture

## 1. Executive Summary

Bug Passport is a local-first, privacy-respecting Android Diagnostic Studio built with **React Native (TypeScript, New Architecture TurboModules)** for the user interface and **Kotlin** for all Android system diagnostics, Shizuku privileged boundary handling, log parsing, redaction, persistence, and report generation.

The architecture strictly enforces separation between presentation (TypeScript/React Native) and privileged/native diagnostic execution (Kotlin + Shizuku `UserService`). JavaScript never constructs shell commands, never accesses Shizuku binder objects directly, and never persists unredacted secrets indefinitely.

---

## 2. Toolchain & Runtime Baseline

| Component | Verified Value | Notes |
|---|---|---|
| Node.js | `>= 22.11.0` | Verified on `v22.12.0` |
| JDK | `17+` | Verified on JDK `19.0.1` for AGP 9 / Gradle `9.4.1` |
| Android SDK | `compileSdk 37`, `targetSdk 36`, `minSdk 24` | Build Tools `37.0.0`, NDK `27.1.12297006` |
| Hardware & Emulator Tested | Pixel 6 (`Android 17` / API `37`), `arm64-v8a` | Live Shizuku UID 2000 & FGS verified |
| React Native | `0.88.1` (New Architecture / TurboModules) | `@react-native-community/cli` `20.2.0` |
| Shizuku API | `dev.rikka.shizuku:api:13.1.5`, `provider:13.1.5` | Modern `UserServiceArgs` + AIDL `IPrivilegeDiagService` |
| Navigation | `@react-navigation/native` (`7.5.2`), `native-stack`, `bottom-tabs` | Native transitions via `react-native-screens` (`4.30.1`) |
| Local DB | Room `2.8.5` (SQLite + KSP `2.2.0-2.0.2`) | Structured sessions, timeline events, crashes, annotations, bounded logs |

---

## 3. High-Level Layer Architecture

```text
+-------------------------------------------------------------------+
|                   React Native Presentation (TS)                  |
|  18 Screens: Dashboard, Investigations, Live Logs, Reports, etc.  |
|  Design System Primitives | ThemeContext | DiagnosticContext      |
+-------------------------------------------------------------------+
                                  |
            Typed TurboModule Bridge (specs/NativeDiagnosticModule.ts)
                                  |
+-------------------------------------------------------------------+
|                 Kotlin Native Diagnostic Layer                    |
|  +------------------------+   +--------------------------------+  |
|  | DiagnosticEngine       |   | ShizukuManager                 |  |
|  | - DeviceInfoCollector  |   | - Binder / Permission Listener |  |
|  | - PackageInspector     |   | - Bind/Perm Mutex & Cooldown   |  |
|  | - LogcatCollector      |   | - AIDL IPrivilegeDiagService   |  |
|  | - LogParser            |   +--------------------------------+  |
|  | - CrashEvidenceParser  |                   | Binder IPC        |
|  | - TimelineGenerator    |   +--------------------------------+  |
|  +------------------------+   | PrivilegeDiagUserService       |  |
|  +------------------------+   | (:shizuku_diag · UID 2000/0)   |  |
|  | Security & Export      |   | - DiagnosticCommandRegistry    |  |
|  | - RedactionEngine      |   | - ProcessBuilder (No sh -c)    |  |
|  | - KeystoreCryptoHelper |   +--------------------------------+  |
|  | - PrivacySettingsStore |                                       |
|  | - ReportGenerator      |   +--------------------------------+  |
|  | - ReportExporter       |   | Persistence & Lifecycle        |  |
|  +------------------------+   | - Room DB (Sessions/Logs/Crsh) |  |
|                               | - InvestigationForegroundSvc   |  |
|                               +--------------------------------+  |
+-------------------------------------------------------------------+
```

---

## 4. Native Module Boundary (`specs/NativeDiagnosticModule.ts`)

React Native's New Architecture TurboModule Codegen generates the strongly typed contract between TypeScript (`NativeDiagnosticRepository.ts`) and Kotlin (`NativeDiagnosticModule.kt`):

- **Promise & Synchronous APIs**: Device telemetry, capability matrix, Shizuku status/permission requests, session CRUD, cached package inventory, crash analysis & attribution, redaction preview, TXT/JSON/ZIP report export (`FileProvider` Share Sheet), and persisted onboarding/theme state (`getAppStateJson`).
- **UI-Thread Marshaling**: Clipboard writes (`ClipboardManager`), system Share Sheet (`Intent.ACTION_CHOOSER`), and Photo/Document Picker (`ACTION_OPEN_DOCUMENT`) marshal cleanly onto Android's main UI thread via `UiThreadUtil.runOnUiThread`.
- **Batched Event Emission (`DeviceEventEmitter`)**:
  - `onLogBatch`: Polls incremental logcat slices every `1500 ms` during an active investigation, parses batches in `LogParser` (cached `ThreadLocal` `SimpleDateFormat` + anchored IDs), stores up to `5,000` entries in `LogRingBuffer`, and emits batches to JavaScript.
  - `onSessionStateChanged`: Emits active session lifecycle transitions (`ACTIVE`, `STOPPING`, `COMPLETED`, `ERROR`).
  - `onShizukuStatusChanged`: Emits live binder availability, permission grant status, and UID privilege level.
  - `onTimelineEvent`: Emits newly recorded milestones (`SESSION_STARTED`, `CRASH_DETECTED`, `SHIZUKU_DISCONNECTED`, `ANNOTATION_ADDED`, `SESSION_STOPPED`).

---

## 5. Shizuku Privileged Process Architecture

Per Shizuku API `13.1.5` guidelines, `Shizuku.newProcess` is avoided in favor of bound AIDL UserServices:

1. `rikka.shizuku.ShizukuProvider` is registered in `AndroidManifest.xml` (`${applicationId}.shizuku`).
2. `PrivilegeDiagUserService` (`@Keep`) implements `IPrivilegeDiagService.Stub` (`src/main/aidl/com/bugpassport/shizuku/IPrivilegeDiagService.aidl`). Do **not** declare it as an Android manifest `<service>`; Shizuku spawns it directly via `app_process`.
3. `ShizukuManager` serializes permission requests and binding with `permMutex` / `bindMutex`, enforces an `8,000 ms` cooldown after failures, resets stale binders on `RemoteException`, and refreshes state cleanly on `onHostResume()`.
4. `DiagnosticCommandRegistry` validates command IDs (`DiagnosticCommandId` enum), buffers, integer PIDs, `-T` timestamp cursors, and package names via regex, capping IPC output at `192 KB` (`BINDER_SAFE_MAX_BYTES`) to prevent `TransactionTooLargeException`.

---

## 6. Session Resilience & Foreground Service

- Active investigations run inside `InvestigationForegroundService` (`android:foregroundServiceType="specialUse"` on Android 14+, paired with runtime `POST_NOTIFICATIONS` on Android 13+).
- Stopping collection calls `context.stopService(...)` directly rather than `startService(ACTION_STOP)`, preventing `BackgroundServiceStartNotAllowedException` when stopped from a background notification.
- Session state (`SessionManager`, guarded by `sessionMutex`), timeline milestones, annotations, crash evidence, and bounded log slices (pruned to `2,000` rows per session) persist immediately in Room SQLite (`BugPassportDatabase`).

---

## 7. Directory Structure

- `specs/NativeDiagnosticModule.ts` — TurboModule TypeScript Codegen interface
- `src/` — TypeScript UI, `BugPassportLogo`, design system primitives, navigation, 18 feature screens, repositories
- `android/app/src/main/aidl/com/bugpassport/shizuku/` — AIDL interface (`IPrivilegeDiagService.aidl`)
- `android/app/src/main/java/com/bugpassport/` — Kotlin native layer:
  - `shizuku/` — `ShizukuManager`, `PrivilegeDiagUserService`, `DiagnosticCommandRegistry`, state models
  - `diagnostics/` — `SessionManager`, `CapabilityChecker`, `DeviceInfoCollector`, `PackageInspector`, `TimelineGenerator`
  - `logcollector/` — `LogcatCollector`, `LogParser`, `LogRingBuffer`
  - `crashanalysis/` — `CrashEvidenceParser`
  - `storage/` — `BugPassportDatabase`, `BugPassportDao`, `Entities`, `SessionStore`
  - `security/` — `KeystoreCryptoHelper`, `PrivacySettingsStore`, `RedactionEngine`
  - `reportgenerator/` — `ReportGenerator`, `ReportExporter` (`.txt`, `.json`, `.zip`)
  - `service/` — `InvestigationForegroundService`
  - `nativebridge/` — `NativeDiagnosticModule`, `NativeDiagnosticPackage`
- `docs/` — Engineering, capability, privacy, Shizuku, native bridge, export, testing, and release docs
