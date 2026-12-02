<p align="center">
  <img src="docs/assets/bug-passport-logo.png" alt="Bug Passport Logo" width="140" />
</p>

<h1 align="center">Bug Passport</h1>

<p align="center">
  <strong>Local-First, Privacy-Focused Android Diagnostic Studio</strong><br />
  Built with React Native (TypeScript, New Architecture TurboModules) &amp; Native Kotlin + Shizuku
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/Platform-Android%207.0%2B%20(API%2024--37)-3DDC84?style=flat-square&logo=android&logoColor=white" />
  <img alt="React Native" src="https://img.shields.io/badge/React%20Native-0.88.1%20New%20Arch-61DAFB?style=flat-square&logo=react&logoColor=black" />
  <img alt="Kotlin" src="https://img.shields.io/badge/Kotlin-2.2.0-7F52FF?style=flat-square&logo=kotlin&logoColor=white" />
  <img alt="Shizuku" src="https://img.shields.io/badge/Shizuku%20API-13.1.5-3B82F6?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-10B981?style=flat-square" />
</p>

---

## Overview

**Bug Passport** is a local-first Android debugging studio built for Android developers, QA engineers, beta testers, and power users who need structured, reproducible bug reports without surrendering privacy to cloud telemetry.

Instead of printing unverified guesses or dumping raw unredacted device logs indefinitely, Bug Passport separates **directly observed device evidence** from **heuristic inferences**, gates every capture behind explicit user consent and a persistent Android foreground notification, and encrypts saved redaction preferences at rest using **Android Keystore (AES-256-GCM)**.

### Core Product Principles
1. **Evidence Before Assumptions** — Crash and anomaly cards explicitly state confidence (`CONFIRMED`, `POSSIBLE`, `UNKNOWN`) and attach observable log/dropbox artifacts rather than guessing blame.
2. **Local Processing Before Cloud** — Zero backend servers, zero analytics SDKs, zero third-party crash uploaders. Everything runs on-device.
3. **Explicit User Consent** — Capturing requires explicit user confirmation per session and runs inside a visible `InvestigationForegroundService` (`specialUse`) with an instant Stop action.
4. **Accurate Capability Detection** — Probes Android API constraints, Shizuku binder status, and privilege UID (`NONE`, `ADB_SHELL` UID `2000`, or `ROOT` UID `0`) dynamically.
5. **Honest Redaction & Export Gates** — Scans for tokens, keys, credentials, emails, phone numbers, IPs, cookies, and personal paths prior to preview/export while clearly reminding users to inspect output before sharing.

---

## Key Features

- **Diagnostic Dashboard & Capability Center**
  - Live device model, Android version, API level, build ID, available RAM, and storage telemetry.
  - Real-time **Shizuku Connection** card and 7-item **Capability Matrix** (`DEVICE_INFO`, `OWN_APP_LOGS`, `PACKAGE_INVENTORY`, `SYSTEM_LOGCAT`, `APP_CRASH_EVIDENCE`, `PROCESS_INSPECTION`, `KERNEL_DMESG`).
- **Guided Shizuku Elevation (Optional, No Root Required)**
  - Uses modern Shizuku `UserServiceArgs` + AIDL (`IPrivilegeDiagService.aidl`) executing in an isolated `:shizuku_diag` process.
  - Strictly enforces an allowlisted `DiagnosticCommandRegistry` in Kotlin—JavaScript never constructs shell strings or touches Binder references.
  - Automatically falls back to own-process sandbox collection if Shizuku is unavailable or disconnected mid-session.
- **Consent-Gated Investigations & Room SQLite Persistence**
  - Filter capture to a single installed application (cached `PackageInspector` app picker) or collect system-wide when Shizuku is authorized.
  - Persists session metadata, timeline milestones, crash findings, user notes, and bounded log excerpts locally via Room (`2.8.5`).
  - Survives activity pauses, screen rotation, and `force-stop` cold restarts (automatically restoring onboarding completion, Dark/Light Studio theme, and saved investigations).
- **High-Throughput Live Log Stream**
  - Bounded `5,000`-line `LogRingBuffer`, incremental `-T` logcat cursor streaming, and batched Kotlin-to-JS event delivery.
  - Search by message text, tag, or priority (`V` / `D` / `I` / `W` / `E` / `F`), pause/auto-scroll controls, tap-to-open **Log Entry Inspector**, and clipboard copy.
- **Crash Analysis, Timeline & Timestamped Annotations**
  - Extracts fatal Java/Kotlin exceptions, ANRs, native tombstones, and process terminations with manual package attribution override.
  - Chronological diagnostic timeline correlating session lifecycle, Shizuku state transitions, crashes, and user notes + optional screenshots selected strictly via Android's system Photo/Document Picker.
- **Privacy Redaction Engine & Multi-Format Export**
  - Toggleable redaction categories plus encrypted custom terms stored with Android Keystore AES-256-GCM.
  - Interactive replacement match summary (`QA***om (len 29)`) and bounded preview before exporting via Android `FileProvider` & Share Sheet as **Plain-Text (`.txt`)**, **Structured JSON (`.json`)**, or **ZIP Evidence Package (`.zip`)**.

---

## System Architecture

```mermaid
flowchart TB
    subgraph RN["React Native UI Layer (TypeScript · New Architecture)"]
        UI["18 Feature Screens & Design System\n(Dashboard, Live Logs, Timeline, Reports, Settings)"]
        Repo["DiagnosticRepository & DiagnosticContext\n(Theme + Session Subscriptions)"]
    end

    TM["Typed TurboModule Bridge\nspecs/NativeDiagnosticModule.ts"]

    subgraph Kotlin["Native Android Diagnostic Engine (Kotlin)"]
        SM["SessionManager & InvestigationForegroundService\n(specialUse Foreground Service + Room Persistence)"]
        Collectors["Collectors & Analyzers\n(LogcatCollector, LogParser, CrashEvidenceParser,\nPackageInspector, DeviceInfoCollector, TimelineGenerator)"]
        Security["Security & Export\n(RedactionEngine, KeystoreCryptoHelper AES-256-GCM,\nPrivacySettingsStore, ReportGenerator, ReportExporter)"]
        ShizMgr["ShizukuManager & CapabilityChecker"]
    end

    subgraph IPC["Shizuku Binder IPC (IPrivilegeDiagService.aidl)"]
        UserSvc["PrivilegeDiagUserService (:shizuku_diag)\nDiagnosticCommandRegistry Allowlist (No sh -c)\nUID 2000 ADB Shell / UID 0 Root"]
    end

    UI --> Repo --> TM
    TM --> SM
    TM --> Security
    TM --> ShizMgr
    SM --> Collectors
    SM --> Security
    Collectors --> ShizMgr
    ShizMgr -->|Binder IPC| UserSvc
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **UI & Navigation** | React Native `0.88.1` (New Architecture / TurboModules), React `19.3.0`, TypeScript `6.x`, React Navigation `7` (`native-stack`, `bottom-tabs`), `react-native-screens`, `react-native-safe-area-context`, `react-native-svg`, `lucide-react-native` |
| **Native Android** | Kotlin `2.2.0`, Coroutines `1.9.0`, Shizuku API & Provider `13.1.5` (`UserServiceArgs` + AIDL) |
| **Persistence & Security** | Room `2.8.5` (SQLite + KSP `2.2.0-2.0.2`), Android Keystore (`AES/GCM/NoPadding`, 256-bit), Android `FileProvider` |
| **Testing & Tooling** | Jest `29.6`, React Native Testing Library `13.3`, Kotlin JUnit (`11` suites / `27` tests), AndroidX Instrumentation Tests, ESLint, Metro (`maxWorkers: 1` for single-worker stability) |

---

## Repository Structure

```text
Bug Passport/
├── App.tsx                                    # Root app shell, ThemeProvider, DiagnosticProvider, ErrorBoundary
├── specs/
│   └── NativeDiagnosticModule.ts              # TurboModule Codegen specification
├── src/
│   ├── components/
│   │   ├── BugPassportLogo.tsx                # Vector hexagon-aperture studio emblem (SVG)
│   │   ├── AppPickerModal.tsx                 # Searchable installed package picker modal
│   │   ├── ConfirmationModal.tsx              # Reusable destructive/session confirmation modal
│   │   ├── FilterBar.tsx                      # Log search input + priority chip bar
│   │   ├── LogRow.tsx                         # Memoized FlatList log entry row
│   │   ├── ScreenContainer.tsx                # Safe-area edge-to-edge screen layout wrapper
│   │   └── SessionCard.tsx                    # Investigation summary card
│   ├── config/env.ts                          # App name, package ID, version, default buffer bounds
│   ├── design-system/Primitives.tsx           # DiagnosticCard, MetricTile, ActionButton, StatusBadge, WarningBanner
│   ├── features/                              # 18 screens across onboarding, dashboard, investigations, logs, crashes, timeline, reports, privacy, settings, shizuku
│   ├── navigation/                            # AppNavigator (Bottom Tabs + Native Stack) & route types
│   ├── repositories/                          # NativeDiagnosticRepository, DiagnosticContext, SampleDiagnosticData
│   ├── theme/                                 # Dark/Light Studio color palettes, typography tokens, ThemeContext
│   ├── types/diagnostics.ts                   # Shared TypeScript interfaces
│   └── utils/                                 # Date/byte formatters & client log filters
├── android/app/src/main/
│   ├── aidl/com/bugpassport/shizuku/          # IPrivilegeDiagService.aidl
│   ├── java/com/bugpassport/
│   │   ├── shizuku/                           # ShizukuManager, PrivilegeDiagUserService, DiagnosticCommandRegistry
│   │   ├── diagnostics/                       # SessionManager, CapabilityChecker, DeviceInfoCollector, PackageInspector, TimelineGenerator
│   │   ├── logcollector/                      # LogcatCollector, LogParser, LogRingBuffer
│   │   ├── crashanalysis/                     # CrashEvidenceParser
│   │   ├── storage/                           # BugPassportDatabase, BugPassportDao, Entities, SessionStore
│   │   ├── security/                          # RedactionEngine, KeystoreCryptoHelper, PrivacySettingsStore
│   │   ├── reportgenerator/                   # ReportGenerator, ReportExporter (.txt, .json, .zip)
│   │   ├── service/                           # InvestigationForegroundService (specialUse)
│   │   └── nativebridge/                      # NativeDiagnosticModule & NativeDiagnosticPackage
│   └── res/                                   # Adaptive icons (anydpi-v26 + monochrome), multi-density mipmaps, FileProvider XML
├── __tests__/                                 # TypeScript / RNTL test suites
├── .github/                                   # GitHub Issue & PR templates
└── docs/                                      # Detailed engineering, privacy, capability, bridge, & testing docs
```

---

## Getting Started

### Prerequisites

- **Node.js**: `>= 22.11.0`
- **JDK**: `17+` (verified on JDK `19.0.1`)
- **Android SDK**: `compileSdk 37`, `targetSdk 36`, `minSdk 24`, Build Tools `37.0.0`, NDK `27.1.12297006`
- **Android Device / Emulator**: API `24+` (`arm64-v8a` / `x86_64`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Run Static Analysis & Unit Tests

```powershell
# TypeScript check
npx tsc --noEmit

# ESLint
npm run lint

# Jest & React Native Testing Library tests
npm test -- --watchAll=false

# Kotlin JUnit unit tests (11 suites) + AndroidTest Kotlin compile
$env:ANDROID_HOME = "C:\Android\sdk"
.\android\gradlew.bat -p android :app:testDebugUnitTest :app:compileDebugAndroidTestKotlin -PreactNativeArchitectures=arm64-v8a
```

### 3. Build APK

#### Debug Build (with Metro)
```powershell
.\android\gradlew.bat -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

#### Standalone Release Build (`Bug Passport.apk`)
> Note: Release builds bundle `index.android.bundle` offline and compile Hermes bytecode. By default `android/app/build.gradle` uses `signingConfigs.debug` for local testing—configure a dedicated release keystore before public distribution.

```powershell
.\android\gradlew.bat -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```
Output artifact: `android/app/build/outputs/apk/release/Bug Passport.apk`

Install onto a connected device via ADB:
```bash
adb install -r "android/app/build/outputs/apk/release/Bug Passport.apk"
```

---

## Enabling Optional Shizuku Elevation (Android 11+, No Root Required)

Bug Passport works out of the box for device telemetry, own-app logs, annotations, and manual bug reporting. To enable **system-wide logcat buffers**, **other-app crash/ANR evidence**, and **system process inspection**:

1. Install the official **Shizuku** app (`moe.shizuku.privileged.api`) on your Android device.
2. Enable **Developer Options -> Wireless Debugging**, pair Shizuku, and tap **Start** inside Shizuku.
3. Open **Bug Passport -> Shizuku Setup** and tap **Request Shizuku Authorization**.
4. Approve the Shizuku prompt (`Allow all the time`) and confirm **Privilege Level** updates to `ADB Shell (UID 2000)` and **UserService Bound** displays `Bound (AIDL)`.

---

## Documentation Index

| Document | Description |
|---|---|
| [Architecture Overview](docs/architecture.md) | Layer diagram, New Architecture TurboModule flow, session resilience, and package layout |
| [Native Bridge Specification](docs/native-bridge.md) | Complete TypeScript/Kotlin TurboModule contract and batched event emitter schema |
| [Diagnostic Capabilities Matrix](docs/diagnostic-capabilities.md) | Honest comparison of Sandbox vs. Shizuku (UID 2000) vs. Root (UID 0) and Android API constraints |
| [Shizuku Integration Guide](docs/shizuku-integration.md) | `UserServiceArgs` + AIDL isolation, `DiagnosticCommandRegistry` allowlisting, and disconnection fallback |
| [Privacy & Security Model](docs/privacy-model.md) | Zero-cloud guarantees, explicit consent gate, AES-256-GCM Keystore encryption, and redaction rules |
| [Redaction & Report Export](docs/redaction-and-export.md) | Redaction match categories, preview behavior, and `.txt` / `.json` / `.zip` export pipeline |
| [Testing & Verification Guide](docs/testing.md) | TypeScript, Jest, Kotlin JUnit, instrumentation tests, and physical device checklist |
| [Release Checklist](docs/release-checklist.md) | Pre-release verification status, signing notes, and privacy/security audit |
| [Contributing Guide](CONTRIBUTING.md) | Engineering rules, repo conventions, and PR validation steps |
| [Code of Conduct](CODE_OF_CONDUCT.md) | Community standards and reporting guidelines |
| [Security Policy](SECURITY.md) | Threat boundaries and responsible vulnerability disclosure |
| [Changelog](CHANGELOG.md) | Release notes and fixes |

---

## License

This project is licensed under the [MIT License](LICENSE).
