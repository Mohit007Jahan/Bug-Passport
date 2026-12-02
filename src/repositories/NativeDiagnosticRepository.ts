import { DeviceEventEmitter, PermissionsAndroid, Platform } from 'react-native';
import NativeDiagnosticModule from '../../specs/NativeDiagnosticModule';
import {
  CrashEvidence,
  DeviceInfo,
  DiagnosticCapability,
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
import {
  DiagnosticRepository,
  StartSessionInput,
} from './DiagnosticRepository';

function getModule() {
  if (!NativeDiagnosticModule) {
    throw new Error('NativeDiagnosticModule TurboModule is not linked.');
  }
  return NativeDiagnosticModule;
}

export class NativeDiagnosticRepository implements DiagnosticRepository {
  readonly isSampleMode = false;

  async getDeviceInfo(): Promise<DeviceInfo> {
    return JSON.parse(await getModule().getDeviceInfoJson());
  }

  async getShizukuStatus(): Promise<ShizukuStatus> {
    return JSON.parse(await getModule().getShizukuStatusJson());
  }

  async requestShizukuPermission(): Promise<ShizukuStatus> {
    return JSON.parse(await getModule().requestShizukuPermission());
  }

  async reconnectShizuku(): Promise<ShizukuStatus> {
    return JSON.parse(await getModule().reconnectShizuku());
  }

  async getCapabilityMatrix(): Promise<DiagnosticCapability[]> {
    return JSON.parse(await getModule().getCapabilityMatrixJson());
  }

  async getInstalledPackages(includeSystem: boolean): Promise<InstalledPackage[]> {
    return JSON.parse(await getModule().getInstalledPackagesJson(includeSystem));
  }

  async getSessions(): Promise<InvestigationSession[]> {
    return JSON.parse(await getModule().getSessionsJson());
  }

  async getSessionById(sessionId: string): Promise<InvestigationSession | null> {
    const raw = await getModule().getSessionByIdJson(sessionId);
    return raw ? JSON.parse(raw) : null;
  }

  async startInvestigation(input: StartSessionInput): Promise<InvestigationSession> {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      try {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        );
      } catch {
        // Non-fatal: native foreground service handles missing notification permission safely
      }
    }
    const raw = await getModule().startInvestigationJson(JSON.stringify(input));
    return JSON.parse(raw);
  }

  async stopInvestigation(sessionId: string): Promise<InvestigationSession> {
    return JSON.parse(await getModule().stopInvestigationJson(sessionId));
  }

  async deleteInvestigation(sessionId: string): Promise<void> {
    await getModule().deleteInvestigation(sessionId);
  }

  async deleteAllInvestigations(): Promise<void> {
    await getModule().deleteAllInvestigations();
  }

  async getLogsForSession(sessionId: string | null): Promise<LogEntry[]> {
    return JSON.parse(await getModule().getLogsForSessionJson(sessionId));
  }

  async clearVisibleLogs(sessionId: string | null): Promise<void> {
    await getModule().clearVisibleLogs(sessionId);
  }

  subscribeToLiveLogs(listener: (batch: LogEntry[]) => void): () => void {
    getModule().addListener('onLogBatch');
    const sub = DeviceEventEmitter.addListener('onLogBatch', (payload: string) => {
      try {
        listener(JSON.parse(payload));
      } catch {
        // Ignore malformed batch
      }
    });
    return () => {
      sub.remove();
      getModule().removeListeners(1);
    };
  }

  subscribeToShizukuChanges(listener: (status: ShizukuStatus) => void): () => void {
    getModule().addListener('onShizukuStatusChanged');
    const sub = DeviceEventEmitter.addListener(
      'onShizukuStatusChanged',
      (payload: string) => {
        try {
          listener(JSON.parse(payload));
        } catch {
          // Ignore
        }
      },
    );
    return () => {
      sub.remove();
      getModule().removeListeners(1);
    };
  }

  subscribeToSessionChanges(
    listener: (session: InvestigationSession) => void,
  ): () => void {
    getModule().addListener('onSessionStateChanged');
    const sub = DeviceEventEmitter.addListener(
      'onSessionStateChanged',
      (payload: string) => {
        try {
          listener(JSON.parse(payload));
        } catch {
          // Ignore
        }
      },
    );
    return () => {
      sub.remove();
      getModule().removeListeners(1);
    };
  }

  async getCrashesForSession(sessionId: string | null): Promise<CrashEvidence[]> {
    return JSON.parse(await getModule().getCrashesForSessionJson(sessionId));
  }

  async updateCrashAttribution(
    crashId: string,
    packageName: string,
  ): Promise<CrashEvidence | null> {
    const raw = await getModule().updateCrashAttributionJson(crashId, packageName);
    return raw ? JSON.parse(raw) : null;
  }

  async getTimelineForSession(sessionId: string): Promise<TimelineEvent[]> {
    return JSON.parse(await getModule().getTimelineForSessionJson(sessionId));
  }

  async getAnnotationsForSession(sessionId: string): Promise<UserAnnotation[]> {
    return JSON.parse(await getModule().getAnnotationsForSessionJson(sessionId));
  }

  async saveAnnotation(
    sessionId: string,
    note: string,
    annotationId?: string,
    linkedEventId?: string,
    screenshotUri?: string,
    screenshotLabel?: string,
  ): Promise<UserAnnotation> {
    const raw = await getModule().saveAnnotationJson(
      sessionId,
      note,
      annotationId ?? null,
      linkedEventId ?? null,
      screenshotUri ?? null,
      screenshotLabel ?? null,
    );
    return JSON.parse(raw);
  }

  async deleteAnnotation(annotationId: string): Promise<void> {
    await getModule().deleteAnnotation(annotationId);
  }

  async pickScreenshotFromUser(): Promise<{ uri: string; label: string } | null> {
    const raw = await getModule().pickScreenshotFromUserJson();
    return raw ? JSON.parse(raw) : null;
  }

  async getRedactionConfig(): Promise<RedactionConfig> {
    return JSON.parse(await getModule().getRedactionConfigJson());
  }

  async saveRedactionConfig(config: RedactionConfig): Promise<void> {
    await getModule().saveRedactionConfigJson(JSON.stringify(config));
  }

  async previewRedaction(
    sessionId: string,
    config: RedactionConfig,
  ): Promise<RedactionPreviewResult> {
    const raw = await getModule().previewRedactionJson(
      sessionId,
      JSON.stringify(config),
    );
    return JSON.parse(raw);
  }

  async generateReport(
    sessionId: string,
    config: RedactionConfig,
  ): Promise<GeneratedReport> {
    const raw = await getModule().generateReportJson(
      sessionId,
      JSON.stringify(config),
    );
    return JSON.parse(raw);
  }

  async exportReport(
    sessionId: string,
    format: ExportFormat,
    includeScreenshots: boolean,
    config: RedactionConfig,
  ): Promise<ExportResult> {
    const raw = await getModule().exportReportJson(
      sessionId,
      format,
      includeScreenshots,
      JSON.stringify(config),
    );
    return JSON.parse(raw);
  }

  async cancelExport(): Promise<void> {
    await getModule().cancelExport();
  }

  async getRetentionSettings(): Promise<RetentionSettings> {
    return JSON.parse(await getModule().getRetentionSettingsJson());
  }

  async saveRetentionSettings(settings: RetentionSettings): Promise<void> {
    await getModule().saveRetentionSettingsJson(JSON.stringify(settings));
  }

  async runSelfDiagnostics(): Promise<string[]> {
    return JSON.parse(await getModule().runSelfDiagnosticsJson());
  }

  async getAppState(): Promise<PersistedAppState> {
    return JSON.parse(await getModule().getAppStateJson());
  }

  async setOnboardingCompleted(completed: boolean): Promise<void> {
    await getModule().setOnboardingCompleted(completed);
  }

  async setThemeMode(mode: 'dark' | 'light'): Promise<void> {
    await getModule().setThemeMode(mode);
  }

  async openShizukuApp(): Promise<boolean> {
    return getModule().openShizukuApp();
  }

  copyToClipboard(text: string): void {
    getModule().copyToClipboard(text);
  }
}
