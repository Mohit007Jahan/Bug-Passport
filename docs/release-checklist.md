# Bug Passport — Release Checklist

## Pre-Release Verification
- [x] `npx tsc --noEmit` passes with zero errors
- [x] `npm run lint` passes with zero errors
- [x] `npm test -- --watchAll=false` passes all suites
- [x] `:app:testDebugUnitTest` passes all 11 Kotlin unit test suites (27 tests)
- [x] `:app:compileDebugAndroidTestKotlin` compiles cleanly
- [x] `:app:assembleRelease` packages standalone `android/app/build/outputs/apk/release/Bug Passport.apk` (`index.android.bundle` + Hermes bytecode)
- [x] Physical Android device verification on **Google Pixel 6 (Android 17 / API 37)** with live Shizuku (`ADB_SHELL` UID 2000, bound `PrivilegeDiagUserService`), `POST_NOTIFICATIONS`, and `specialUse` Foreground Service lifecycle
- [ ] Configure dedicated production release signing keystore (replace `signingConfigs.debug` fallback in `android/app/build.gradle` via environment/gradle properties before public store or GitHub binary distribution)
- [ ] Re-verify `enableProguardInReleaseBuilds = true` on physical device for Shizuku `PrivilegeDiagUserService` & React Native TurboModule keep rules (`proguard-rules.pro`)

## Privacy & Security Audit
- [x] Zero cloud backends, analytics SDKs, or remote log uploaders
- [x] Explicit consent required before starting investigation
- [x] Persistent foreground notification active during collection (`InvestigationForegroundService`)
- [x] No unrestricted shell execution from JavaScript (`DiagnosticCommandRegistry` enum allowlist + `ProcessBuilder`)
- [x] Automatic redaction preview + disclaimer shown prior to export
- [x] One-tap individual and full local data deletion implemented
