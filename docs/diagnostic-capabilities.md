# Bug Passport — Diagnostic Capabilities Matrix & Android Restrictions

## 1. Core Honesty Principle

Bug Passport **never fabricates capabilities or diagnostic results**. Every capability in the Capability Center is probed at runtime against the actual Android API level, granted runtime/special permissions, and live Shizuku binder/UID state.

## 2. Capability Matrix

| Capability ID | Capability Name | Without Shizuku (Standard App) | With Shizuku (ADB Shell, UID 2000) | With Shizuku (Root, UID 0) | Technical Constraint |
|---|---|---|---|---|---|
| `DEVICE_INFO` | Basic Device & Build Info | **Available** | **Available** | **Available** | `android.os.Build`, `ActivityManager.MemoryInfo`, storage stats |
| `OWN_APP_LOGS` | Own Application Logcat | **Available** | **Available** | **Available** | Standard Android sandbox allows reading logs from app's own UID (`logcat --pid=<self>`) |
| `PACKAGE_INVENTORY` | Installed Package Inventory | **Available (with `QUERY_ALL_PACKAGES` / `<queries>`)** | **Available** | **Available** | Play Store policies restrict `QUERY_ALL_PACKAGES`; sideloaded/debug diagnostic apps declare it or fall back to queryable intents |
| `SYSTEM_LOGCAT` | System-Wide Logcat Buffers (`main`, `system`, `crash`, `events`) | **Unavailable** (unless `READ_LOGS` granted via ADB) | **Available** | **Available** | `android.permission.READ_LOGS` is `signature|privileged|development` |
| `APP_CRASH_EVIDENCE` | System Crash / ANR Extraction (`dumpsys dropbox`, `logcat -b crash`) | **Unavailable** (Own process only) | **Available** (Shell-readable buffers & dropbox) | **Available** | Unprivileged apps cannot inspect other apps' crash buffers |
| `PROCESS_INSPECTION` | Running Processes & Memory (`dumpsys activity processes`) | **Unavailable** (`getRunningAppProcesses` returns only self since API 22) | **Available** | **Available** | Android sandbox hides other apps' processes from unprivileged APIs |
| `KERNEL_DMESG` | Kernel Ring Buffer (`dmesg`) | **Unavailable** | **Restricted** (Blocked by SELinux `dmesg_restrict` on most non-root devices) | **Available** | Requires root / `CAP_SYSLOG` on modern Android kernels |
| `FULL_BUGREPORT` | Full `adb bugreport` Archive | **External / Unavailable** | **Restricted / External** | **Restricted** | Triggering full `bugreport` is heavy and system-mediated; Bug Passport focuses on targeted session evidence |

## 3. Android Version-Specific Constraints

### Android 11+ (API 30+)
- **Package Visibility**: Requires `<queries>` or `QUERY_ALL_PACKAGES` to list installed packages.
- **Wireless Debugging**: Shizuku can be started on-device via Wireless Debugging without a persistent USB PC connection.

### Android 13+ (API 33+)
- **Notification Permission (`POST_NOTIFICATIONS`)**: Required at runtime to display the persistent Foreground Service notification during active investigations.
- **Background Logcat Access**: System may prompt or restrict `READ_LOGS` even if granted via ADB; Shizuku `UserService` executing inside UID 2000 bypasses per-app `READ_LOGS` revocation while Shizuku remains running.

### Android 14+ (API 34+)
- **Foreground Service Types**: Every foreground service must declare `android:foregroundServiceType`. Bug Passport uses `specialUse` with `SPECIAL_USE_FGS_SUBTYPE` property for user-initiated diagnostic investigations, avoiding `dataSync`'s 6-hour/24-hour cap on Android 15.

### Android 15+ (API 35+)
- **Stricter FGS Start Rules**: Foreground services must be started from a visible foreground UI state (user pressing "Start Investigation").

## 4. Fallback Behavior When Shizuku Is Unavailable

When Shizuku is not installed, not running, or unauthorized:
1. Bug Passport clearly reports `Shizuku Status: Not Installed / Not Running / Permission Denied`.
2. Users can still:
   - Inspect device hardware, OS build, memory, and storage telemetry.
   - Collect Bug Passport's own process logs and run self-diagnostic checks.
   - Create investigations, record timestamped manual annotations, attach user-selected screenshots via Android's Photo Picker / Document Picker, and export structured bug reports.
3. Missing system log / crash sources are logged explicitly in the session timeline (`DIAGNOSTIC_SOURCE_UNAVAILABLE`) and reflected in the report's **Evidence Limitations** section.
