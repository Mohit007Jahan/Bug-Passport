# Bug Passport — Phased Implementation Plan

## Phase Execution Tracker

| Phase | Scope | Verification Criteria |
|---|---|---|
| **Phase 0** | Workspace inspection, toolchain research, architecture & privacy docs | `docs/architecture.md`, `docs/diagnostic-capabilities.md`, `docs/privacy-model.md`, `docs/implementation-plan.md` created |
| **Phase 1** | React Native `0.88.1` CLI init, TS config, Android config, Navigation, Design Tokens, Theme, Error Boundary, Base UI | App compiles (`assembleDebug`) and launches cleanly on `pixel_33_avd` |
| **Phase 2** | Complete 18-screen navigation structure and reusable diagnostic UI components with isolated sample data | All 18 screens navigable, dark/light theme functional, loading/empty/error states implemented |
| **Phase 3** | Shizuku API `13.1.5` integration, `ShizukuProvider`, AIDL `IPrivilegeDiagService`, `DiagnosticCommandRegistry`, TurboModule `NativeDiagnosticModule` | Shizuku status/permission/UID/command registry unit tests pass; APK builds cleanly |
| **Phase 4** | Native Diagnostic Engine (`DeviceInfoCollector`, `PackageInspector`, `LogcatCollector`, `LogParser`, `CrashEvidenceParser`, `TimelineGenerator`) | Kotlin unit tests pass for parser, crash categorizer, timeline ordering, cancellation |
| **Phase 5** | Investigation Sessions (Room DB, `InvestigationForegroundService`, session lifecycle, persistence, recovery, deletion) | Room DAO/Repository tests pass; session survives navigation & recreation |
| **Phase 6** | Live Logs (batched ring-buffer streaming, priority/tag/text filters, search) & Crash Investigation screen | Large stream stress test, malformed line handling, UI responsiveness verified |
| **Phase 7** | Privacy & Redaction (`RedactionEngine`, Keystore AES-GCM, retention controls, consent workflow, manual redaction) | Redaction unit tests pass for tokens/emails/IPs/paths/passwords; no secret leakage in logs |
| **Phase 8** | Report Generation & Export (TXT, JSON, ZIP with screenshots, report preview, SAF/Share sheet, cancellation) | Exporter unit tests pass including empty/incomplete evidence scenarios |
| **Phase 9** | Advanced UI Integration (wire all screens to real native TurboModule + Room data, remove production mocks) | End-to-end flows work with live native data on emulator |
| **Phase 10** | QA & Automated Testing (Jest + RNTL, Kotlin JUnit, Android instrumentation/Gradle, Emulator run on `pixel_33_avd`) | All automated suites pass; emulator UI & log collection verified |
| **Phase 11** | Optimization, security/accessibility review, release build config (`Bug Passport.apk`), brand logo & UI polish, final documentation | `README.md`, `LICENSE`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`, `.github/` templates & CI, and `docs/` (`architecture.md`, `native-bridge.md`, `diagnostic-capabilities.md`, `shizuku-integration.md`, `privacy-model.md`, `redaction-and-export.md`, `testing.md`, `release-checklist.md`) |
