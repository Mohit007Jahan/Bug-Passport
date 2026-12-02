import {
  CrashEvidence,
  DeviceInfo,
  DiagnosticCapability,
  DiagnosticSourceId,
  ExportFormat,
  ExportResult,
  GeneratedReport,
  InstalledPackage,
  InvestigationSession,
  LogEntry,
  PersistedAppState,
  RedactionConfig,
  RedactionPreviewResult,
  RetentionSettings,
  ShizukuStatus,
  TimelineEvent,
  UserAnnotation,
} from '../types/diagnostics';

export interface StartSessionInput {
  title: string;
  problemDescription: string;
  reproductionSteps: string;
  targetPackageName: string | null;
  selectedSources: DiagnosticSourceId[];
}

export interface DiagnosticRepository {
  readonly isSampleMode: boolean;

  getDeviceInfo(): Promise<DeviceInfo>;
  getShizukuStatus(): Promise<ShizukuStatus>;
  requestShizukuPermission(): Promise<ShizukuStatus>;
  reconnectShizuku(): Promise<ShizukuStatus>;
  getCapabilityMatrix(): Promise<DiagnosticCapability[]>;
  getInstalledPackages(includeSystem: boolean): Promise<InstalledPackage[]>;

  getSessions(): Promise<InvestigationSession[]>;
  getSessionById(sessionId: string): Promise<InvestigationSession | null>;
  startInvestigation(input: StartSessionInput): Promise<InvestigationSession>;
  stopInvestigation(sessionId: string): Promise<InvestigationSession>;
  deleteInvestigation(sessionId: string): Promise<void>;
  deleteAllInvestigations(): Promise<void>;

  getLogsForSession(sessionId: string | null): Promise<LogEntry[]>;
  clearVisibleLogs(sessionId: string | null): Promise<void>;
  subscribeToLiveLogs(listener: (batch: LogEntry[]) => void): () => void;
  subscribeToShizukuChanges(listener: (status: ShizukuStatus) => void): () => void;
  subscribeToSessionChanges(
    listener: (session: InvestigationSession) => void,
  ): () => void;

  getCrashesForSession(sessionId: string | null): Promise<CrashEvidence[]>;
  updateCrashAttribution(
    crashId: string,
    packageName: string,
  ): Promise<CrashEvidence | null>;

  getTimelineForSession(sessionId: string): Promise<TimelineEvent[]>;

  getAnnotationsForSession(sessionId: string): Promise<UserAnnotation[]>;
  saveAnnotation(
    sessionId: string,
    note: string,
    annotationId?: string,
    linkedEventId?: string,
    screenshotUri?: string,
    screenshotLabel?: string,
  ): Promise<UserAnnotation>;
  deleteAnnotation(annotationId: string): Promise<void>;
  pickScreenshotFromUser(): Promise<{ uri: string; label: string } | null>;

  getRedactionConfig(): Promise<RedactionConfig>;
  saveRedactionConfig(config: RedactionConfig): Promise<void>;
  previewRedaction(
    sessionId: string,
    config: RedactionConfig,
  ): Promise<RedactionPreviewResult>;

  generateReport(
    sessionId: string,
    config: RedactionConfig,
  ): Promise<GeneratedReport>;
  exportReport(
    sessionId: string,
    format: ExportFormat,
    includeScreenshots: boolean,
    config: RedactionConfig,
  ): Promise<ExportResult>;
  cancelExport(): Promise<void>;

  getRetentionSettings(): Promise<RetentionSettings>;
  saveRetentionSettings(settings: RetentionSettings): Promise<void>;
  runSelfDiagnostics(): Promise<string[]>;
  getAppState(): Promise<PersistedAppState>;
  setOnboardingCompleted(completed: boolean): Promise<void>;
  setThemeMode(mode: 'dark' | 'light'): Promise<void>;
  openShizukuApp(): Promise<boolean>;
  copyToClipboard(text: string): void;
}
