import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  // Device & Shizuku (Phase 3)
  getDeviceInfoJson(): Promise<string>;
  getShizukuStatusJson(): Promise<string>;
  requestShizukuPermission(): Promise<string>;
  reconnectShizuku(): Promise<string>;
  getCapabilityMatrixJson(): Promise<string>;
  getInstalledPackagesJson(includeSystem: boolean): Promise<string>;

  // Diagnostic Sessions & Live Logs (Phases 4-6)
  getSessionsJson(): Promise<string>;
  getSessionByIdJson(sessionId: string): Promise<string | null>;
  startInvestigationJson(inputJson: string): Promise<string>;
  stopInvestigationJson(sessionId: string): Promise<string>;
  deleteInvestigation(sessionId: string): Promise<void>;
  deleteAllInvestigations(): Promise<void>;
  getLogsForSessionJson(sessionId: string | null): Promise<string>;
  clearVisibleLogs(sessionId: string | null): Promise<void>;

  // Crashes, Timeline & Annotations (Phases 4-6)
  getCrashesForSessionJson(sessionId: string | null): Promise<string>;
  updateCrashAttributionJson(crashId: string, packageName: string): Promise<string | null>;
  getTimelineForSessionJson(sessionId: string): Promise<string>;
  getAnnotationsForSessionJson(sessionId: string): Promise<string>;
  saveAnnotationJson(
    sessionId: string,
    note: string,
    annotationId: string | null,
    linkedEventId: string | null,
    screenshotUri: string | null,
    screenshotLabel: string | null,
  ): Promise<string>;
  deleteAnnotation(annotationId: string): Promise<void>;
  pickScreenshotFromUserJson(): Promise<string | null>;

  // Privacy, Redaction & Export (Phases 7-8)
  getRedactionConfigJson(): Promise<string>;
  saveRedactionConfigJson(configJson: string): Promise<void>;
  previewRedactionJson(sessionId: string, configJson: string): Promise<string>;
  generateReportJson(sessionId: string, configJson: string): Promise<string>;
  exportReportJson(
    sessionId: string,
    format: string,
    includeScreenshots: boolean,
    configJson: string,
  ): Promise<string>;
  cancelExport(): Promise<void>;
  getRetentionSettingsJson(): Promise<string>;
  saveRetentionSettingsJson(settingsJson: string): Promise<void>;
  runSelfDiagnosticsJson(): Promise<string>;

  // App preferences & system intents
  getAppStateJson(): Promise<string>;
  setOnboardingCompleted(completed: boolean): Promise<void>;
  setThemeMode(mode: string): Promise<void>;
  openShizukuApp(): Promise<boolean>;

  // Utilities & Native EventEmitter contract
  copyToClipboard(text: string): void;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('NativeDiagnosticModule') as Spec | null;
