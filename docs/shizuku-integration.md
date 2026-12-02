# Bug Passport — Shizuku Integration Guide

## 1. Overview

Bug Passport integrates **Shizuku API `13.1.5`** (`dev.rikka.shizuku:api` & `dev.rikka.shizuku:provider`) using the modern `Shizuku.UserServiceArgs` + AIDL architecture rather than the deprecated `Shizuku.newProcess` API.

This allows optional, user-approved elevation to **ADB Shell (`UID 2000`)** via Wireless Debugging (no root required) or **Root (`UID 0`)** on rooted devices, while maintaining a clean fallback to standard Android app sandbox diagnostics whenever Shizuku is unavailable.

---

## 2. Manifest, Provider & UserService Configuration

- **`rikka.shizuku.ShizukuProvider`**: Declared in `android/app/src/main/AndroidManifest.xml` with authority `${applicationId}.shizuku` and `android.permission.INTERACT_ACROSS_USERS_FULL`.
- **`<queries>` Visibility**: `<package android:name="moe.shizuku.privileged.api" />` lets `AndroidShizukuGateway.isShizukuAppInstalled()` detect Shizuku accurately on Android 11+ (`API 30+`).
- **`PrivilegeDiagUserService`**:
  - Spawned directly by Shizuku inside an isolated `:shizuku_diag` process (`UserServiceArgs.processNameSuffix("shizuku_diag")`).
  - Annotated with `@Keep` (class and constructors) and preserved in `android/app/proguard-rules.pro`.
  - **Must not** be declared as a `<service>` entry inside `AndroidManifest.xml` (Shizuku launches `UserService` instances via `app_process`, not `Context.startService`).
  - Exits cleanly on `destroy()` via `exitProcess(0)`.

---

## 3. Connection State Machine & Resilience (`ShizukuManager.kt`)

| `ShizukuConnectionState` | Trigger / Meaning | UI Presentation |
|---|---|---|
| `NOT_INSTALLED` | `moe.shizuku.privileged.api` not present and binder inactive | Sandbox mode; shows setup guide & install instructions |
| `NOT_RUNNING` | Shizuku app installed, `Shizuku.pingBinder()` false | Sandbox mode; prompts user to start Shizuku via Wireless Debugging |
| `PERMISSION_REQUIRED` | Binder active, runtime Shizuku grant not yet requested/granted | Shows **Request Shizuku Authorization** CTA |
| `PERMISSION_DENIED` | User explicitly denied or revoked Shizuku grant | Reports denial honestly; sandbox diagnostics remain enabled |
| `AUTHORIZED` | Binder active & runtime grant granted; inspects `Shizuku.getUid()` (`0` Root / `2000` ADB Shell) | Binds `IPrivilegeDiagService` over Binder IPC and activates elevated capabilities |

### Concurrency & Failure Recovery
- **Serialized Requests**: `permMutex` and `bindMutex` prevent duplicate permission dialogs or concurrent `bindUserService` races during resume or rapid user taps.
- **Bind Cooldown**: A `8,000 ms` `BIND_FAILURE_COOLDOWN_MS` prevents tight reconnect loops if binding fails transiently, while explicit **Refresh / Reconnect Service** resets the cooldown immediately.
- **Lifecycle Refresh**: `NativeDiagnosticModule.onHostResume()` invokes `shizukuManager.refreshOnHostResume()`, resolving any pending permission flow cleanly when returning from Shizuku.
- **`RemoteException` Handling**: If `userService.executeCommand(...)` throws `RemoteException` or returns binder error codes (`-10` / `-11`), `ShizukuManager` resets `serviceBound = false` and `LogcatCollector` falls back to own-process sandbox collection without crashing.

---

## 4. Privileged Boundary & `DiagnosticCommandRegistry`

JavaScript **never** passes raw shell strings or touches Binder references. Every privileged call executes via `DiagnosticCommandId` through `ProcessBuilder` (never `sh -c`):

| `DiagnosticCommandId` | Privilege Required | Validated Parameters & Limits |
|---|---|---|
| `LOGCAT_SNAPSHOT` | Shizuku (or fallback) | `buffer` in `{main, system, crash, events}`; `lines` clamped `1..2000`; optional integer `pid`; optional `-T` `since` cursor (`MM-dd HH:mm:ss.SSS`); timeout `8s`; cap `192 KB` |
| `LOGCAT_CRASH_DUMP` | Shizuku | `lines` clamped `1..1000`; optional `-T` `since` cursor; timeout `6s`; cap `192 KB` |
| `DUMPSYS_DROPBOX_PRINT` | Shizuku | `tag` strictly allowlisted (`data_app_crash`, `data_app_anr`, `system_app_crash`, `system_app_anr`, `SYSTEM_TOMBSTONE`); timeout `8s`; cap `192 KB` |
| `DUMPSYS_ACTIVITY_PROCESSES` | Shizuku | Optional `package` matching `^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+)+$`; timeout `6s`; cap `192 KB` |
| `GETPROP_DIAGNOSTIC` | Standard / Shizuku | Read-only `getprop`; timeout `3s`; cap `128 KB` |
| `DMESG_TAIL` | **Root (`UID 0`)** | Rejects non-root calls cleanly (`Process.myUid() == 0` guard); timeout `5s`; cap `192 KB` |

All Shizuku UserService outputs are truncated at `BINDER_SAFE_MAX_BYTES = 192 * 1024` bytes to stay well below Android's 1 MB Binder IPC transaction limit (`TransactionTooLargeException`).
