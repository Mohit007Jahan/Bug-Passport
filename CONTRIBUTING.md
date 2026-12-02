# Contributing to Bug Passport

Thank you for contributing to **Bug Passport**. Because Bug Passport is a local-first diagnostic and privacy-sensitive utility, all contributions must uphold strict architectural, security, and honesty standards.

---

## Core Engineering Principles

1. **Evidence Before Assumptions**
   - Never fabricate crash root causes, confidence scores, system metrics, or runtime capabilities.
   - Distinguish **directly observed facts** from **inferred explanations** (`CONFIRMED` vs `POSSIBLE` vs `UNKNOWN`).
2. **Local-First & Zero Telemetry**
   - Do not add analytics SDKs, crash-reporting clouds, remote endpoints, or silent background collection.
   - Do not request `INTERNET` or cloud sync permissions for diagnostic features.
3. **Privileged Boundary Isolation**
   - JavaScript/TypeScript **never** constructs shell commands, spawns processes, or accesses Shizuku `IBinder` internals.
   - Every privileged diagnostic action must reside in Kotlin under `android/app/src/main/java/com/bugpassport/shizuku/` and execute exclusively via `DiagnosticCommandRegistry` (`DiagnosticCommandId` enum + strict regex argument validation + `ProcessBuilder` with timeout and output byte limits — never `sh -c`).
4. **Explicit Consent & User Control**
   - Diagnostic collection requires explicit UI consent and an active foreground service notification (`InvestigationForegroundService`).
   - Screenshots and diagnostic attachments are strictly user-initiated via Android's system picker.

---

## Repository Layout

```text
Bug Passport/
├── App.tsx                             # Root React Native entry + ThemeProvider + DiagnosticProvider + ErrorBoundary
├── specs/
│   └── NativeDiagnosticModule.ts       # React Native New Architecture TurboModule Codegen spec
├── src/
│   ├── components/                     # Reusable UI building blocks (BugPassportLogo, SessionCard, AppPickerModal, etc.)
│   ├── config/                         # App metadata & environment constants
│   ├── design-system/                  # Primitives (DiagnosticCard, MetricTile, ActionButton, StatusBadge, WarningBanner)
│   ├── features/                       # Screen modules (onboarding, dashboard, investigations, logs, crashes, timeline, reports, privacy, settings, shizuku)
│   ├── navigation/                     # React Navigation stack & bottom tabs
│   ├── repositories/                   # DiagnosticContext + NativeDiagnosticRepository + SampleDiagnosticData
│   ├── theme/                          # Dark/Light color tokens, typography scale, ThemeContext
│   ├── types/                          # Shared TypeScript diagnostic domain models
│   └── utils/                          # Formatting & client-side log filtering utilities
├── android/app/src/main/
│   ├── aidl/com/bugpassport/shizuku/   # IPrivilegeDiagService.aidl for Shizuku UserService IPC
│   ├── java/com/bugpassport/           # Kotlin native modules, Shizuku bridge, Room DB, Keystore, collectors, exporters
│   └── res/                            # Adaptive icons, mipmaps, FileProvider paths, styles
├── __tests__/                          # Jest & React Native Testing Library tests
└── docs/                               # Architecture, capabilities, privacy, Shizuku, native bridge, testing, release docs
```

---

## Local Development Setup

### Prerequisites
- **Node.js**: `>= 22.11.0`
- **JDK**: `17+` (verified on JDK `19.0.1`)
- **Android SDK**: `compileSdkVersion 37`, `targetSdkVersion 36`, `minSdkVersion 24`, Build Tools `37.0.0`, NDK `27.1.12297006`
- **Physical Android Device or Emulator**: Android 7.0+ (`API 24+`); Android 11+ (`API 30+`) recommended for Shizuku via Wireless Debugging.

### Install Dependencies
```bash
npm install
```

### Mandatory Verification Before Opening a PR

Run all TypeScript, lint, Jest, and Kotlin test checks:

```powershell
# 1. TypeScript static check
npx tsc --noEmit

# 2. ESLint
npm run lint

# 3. JavaScript & React Native Testing Library suite
npm test -- --watchAll=false

# 4. Kotlin unit tests & AndroidTest compilation
$env:ANDROID_HOME = "C:\Android\sdk"
.\android\gradlew.bat -p android :app:testDebugUnitTest :app:compileDebugAndroidTestKotlin -PreactNativeArchitectures=arm64-v8a
```

### Building APKs

```powershell
# Debug APK
.\android\gradlew.bat -p android :app:assembleDebug -PreactNativeArchitectures=arm64-v8a

# Release APK (outputs android/app/build/outputs/apk/release/Bug Passport.apk)
.\android\gradlew.bat -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

---

## Pull Request Guidelines
- Keep changes focused and modular; match existing Kotlin package and React Native feature-folder organization.
- Add unit tests for any new `RedactionEngine`, `LogParser`, `CrashEvidenceParser`, `DiagnosticCommandRegistry`, or TypeScript filter/UI behavior.
- Never alter `KeystoreCryptoHelper`, `RedactionEngine`, or `DiagnosticCommandRegistry` without verifying against existing security invariants in [SECURITY.md](SECURITY.md).
- Update relevant markdown documentation in `docs/` when changing public TurboModule methods, capabilities, or build requirements.
