## Summary
Briefly describe what this PR changes and why.

## Architectural & Privacy Checklist
- [ ] Preserves 100% local-first execution (no telemetry, analytics, or network calls added).
- [ ] JavaScript never constructs shell strings or accesses Shizuku binders directly.
- [ ] Any new privileged command is allowlisted in `DiagnosticCommandRegistry` using `ProcessBuilder` (never `sh -c`) with validated arguments, timeout, and output bounds.
- [ ] Automated redaction behavior or export security guarantees remain intact.
- [ ] Relevant docs in `docs/` updated if native interfaces or capabilities changed.

## Verification Run
- [ ] `npx tsc --noEmit`
- [ ] `npm run lint`
- [ ] `npm test -- --watchAll=false`
- [ ] `.\android\gradlew.bat -p android :app:testDebugUnitTest :app:compileDebugAndroidTestKotlin -PreactNativeArchitectures=arm64-v8a`
- [ ] Tested on Android Emulator or Physical Device (state model & Android API level)
