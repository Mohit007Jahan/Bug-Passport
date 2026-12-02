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
  RedactionFinding,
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

const now = Date.now();

const SAMPLE_DEVICE: DeviceInfo = {
  manufacturer: 'Sample Hardware',
  brand: 'Preview',
  model: 'UI Development Harness',
  device: 'dev_harness',
  androidVersion: '13 (Preview Sample)',
  apiLevel: 33,
  buildId: 'SAMPLE.UI.DEV',
  buildFingerprint: 'sample/preview/dev_harness:13/UI/dev-keys',
  securityPatch: '2026-01-01',
  abis: ['arm64-v8a', 'x86_64'],
  totalRamBytes: 6 * 1024 * 1024 * 1024,
  availableRamBytes: 2.4 * 1024 * 1024 * 1024,
  totalStorageBytes: 128 * 1024 * 1024 * 1024,
  availableStorageBytes: 54.2 * 1024 * 1024 * 1024,
  appVersionName: '1.0.0',
  appVersionCode: 1,
};

export const DEFAULT_REDACTION_CONFIG: RedactionConfig = {
  enabledCategories: {
    EMAIL: true,
    PHONE: true,
    IP_ADDRESS: true,
    AUTH_TOKEN: true,
    API_KEY: true,
    PASSWORD: true,
    SESSION_ID: true,
    PERSONAL_PATH: true,
  },
  customTerms: [],
};

/**
 * Isolated Phase 2 development store.
 * Replaced by NativeDiagnosticRepository in Phase 9.
 */
export class SampleDiagnosticRepository implements DiagnosticRepository {
  readonly isSampleMode = true;

  private shizukuStatus: ShizukuStatus = {
    installed: true,
    running: false,
    permissionGranted: false,
    connectionState: 'NOT_RUNNING',
    privilegeLevel: 'NONE',
    uid: null,
    shizukuVersion: 13,
    serviceBound: false,
    lastCheckedAt: now,
    statusDetail:
      'Sample preview state: Shizuku service not running. Start Shizuku via Wireless Debugging to test elevated buffers.',
  };

  private packages: InstalledPackage[] = [
    {
      packageName: 'com.example.camerapreview',
      appName: 'Camera Notes',
      versionName: '2.4.1',
      versionCode: 20401,
      isSystemApp: false,
      uid: 10241,
    },
    {
      packageName: 'com.example.syncclient',
      appName: 'Offline Sync Client',
      versionName: '1.9.0',
      versionCode: 19000,
      isSystemApp: false,
      uid: 10255,
    },
    {
      packageName: 'com.android.settings',
      appName: 'Settings',
      versionName: '13',
      versionCode: 33,
      isSystemApp: true,
      uid: 1000,
    },
  ];

  private sessions: InvestigationSession[] = [
    {
      id: 'INV-20261130-001',
      title: 'Camera freeze on network handoff (Sample)',
      problemDescription:
        'UI stalled for 8 seconds after switching from Wi-Fi to LTE while saving photo.',
      reproductionSteps:
        '1. Open target app\n2. Capture photo\n3. Toggle Wi-Fi off during save',
      targetPackageName: 'com.example.camerapreview',
      status: 'COMPLETED',
      startedAtMs: now - 3600_000,
      endedAtMs: now - 3300_000,
      selectedSources: ['DEVICE_INFO', 'OWN_LOGS', 'SYSTEM_LOGCAT', 'CRASH_BUFFER'],
      shizukuStateAtStart: 'AUTHORIZED',
      privilegeAtStart: 'ADB_SHELL',
      logCount: 6,
      errorCount: 2,
      crashCount: 1,
      annotationCount: 1,
      collectionWarnings: [
        'Sample data displayed for Phase 2 UI inspection only.',
      ],
      summary:
        'Captured 1 IllegalStateException stack trace and 2 error log entries during session window.',
    },
  ];

  private logs: LogEntry[] = [
    {
      id: 'log-1',
      timestampMs: now - 3590_000,
      formattedTime: '12:01:10.114',
      pid: 4120,
      tid: 4120,
      priority: 'I',
      tag: 'BugPassport',
      message: 'Investigation INV-20261130-001 initialized (Sample mode)',
      buffer: 'main',
    },
    {
      id: 'log-2',
      timestampMs: now - 3540_000,
      formattedTime: '12:02:00.402',
      pid: 9812,
      tid: 9840,
      priority: 'D',
      tag: 'CameraNotes',
      message: 'Starting upload request to endpoint https://192.168.1.44/upload',
      buffer: 'main',
    },
    {
      id: 'log-3',
      timestampMs: now - 3510_000,
      formattedTime: '12:02:30.918',
      pid: 9812,
      tid: 9840,
      priority: 'W',
      tag: 'ConnectivityWatch',
      message: 'NetworkCallback lost transport=WIFI, auth=Bearer eyJhbGciOiJIUzI1NiJ9.sample',
      buffer: 'main',
    },
    {
      id: 'log-4',
      timestampMs: now - 3480_000,
      formattedTime: '12:03:00.044',
      pid: 9812,
      tid: 9812,
      priority: 'E',
      tag: 'AndroidRuntime',
      message: 'FATAL EXCEPTION: main (user=alex@example.com) java.lang.IllegalStateException: CameraCaptureSession closed',
      buffer: 'crash',
    },
  ];

  private crashes: CrashEvidence[] = [
    {
      id: 'crash-1',
      sessionId: 'INV-20261130-001',
      packageName: 'com.example.camerapreview',
      processName: 'com.example.camerapreview',
      timestampMs: now - 3480_000,
      category: 'JAVA_EXCEPTION',
      title: 'java.lang.IllegalStateException: CameraCaptureSession closed',
      stackTrace:
        'java.lang.IllegalStateException: CameraCaptureSession closed\n' +
        '  at android.hardware.camera2.impl.CameraCaptureSessionImpl.checkNotClosed(CameraCaptureSessionImpl.java:682)\n' +
        '  at com.example.camerapreview.CaptureController.submit(CaptureController.kt:144)',
      contextLogs: [
        '12:02:30.918 W ConnectivityWatch: NetworkCallback lost transport=WIFI',
        '12:03:00.044 E AndroidRuntime: FATAL EXCEPTION: main',
      ],
      confidence: 'CONFIRMED',
      confidenceReason:
        'Exception stack trace and FATAL EXCEPTION marker were directly observed in the collected crash buffer.',
      missingInformation: [
        'Native tombstone unavailable without root or system tombstone access.',
      ],
    },
  ];

  private timeline: TimelineEvent[] = [
    {
      id: 'tl-1',
      sessionId: 'INV-20261130-001',
      timestampMs: now - 3600_000,
      category: 'SESSION_STARTED',
      title: 'Investigation Started',
      description: 'Consent confirmed. Diagnostic buffers initialized.',
      severity: 'INFO',
    },
    {
      id: 'tl-2',
      sessionId: 'INV-20261130-001',
      timestampMs: now - 3500_000,
      category: 'ANNOTATION_ADDED',
      title: 'User Note Added',
      description: 'Toggled Wi-Fi off while photo save spinner was visible.',
      severity: 'INFO',
    },
    {
      id: 'tl-3',
      sessionId: 'INV-20261130-001',
      timestampMs: now - 3480_000,
      category: 'CRASH_DETECTED',
      title: 'Java Exception Detected',
      description: 'IllegalStateException in com.example.camerapreview',
      severity: 'CRITICAL',
      evidenceRefId: 'crash-1',
    },
    {
      id: 'tl-4',
      sessionId: 'INV-20261130-001',
      timestampMs: now - 3300_000,
      category: 'SESSION_STOPPED',
      title: 'Investigation Stopped',
      description: 'Session finalized cleanly.',
      severity: 'INFO',
    },
  ];

  private annotations: UserAnnotation[] = [
    {
      id: 'ann-1',
      sessionId: 'INV-20261130-001',
      timestampMs: now - 3500_000,
      updatedAtMs: now - 3500_000,
      note: 'Toggled Wi-Fi off while photo save spinner was visible.',
      linkedEventId: 'tl-3',
    },
  ];

  private redactionConfig: RedactionConfig = DEFAULT_REDACTION_CONFIG;
  private retentionSettings: RetentionSettings = {
    autoRetentionDays: 30,
    keepExportCopies: false,
    persistBoundedLogs: true,
  };
  private onboardingCompleted = false;
  private themeMode: 'dark' | 'light' = 'dark';

  async getDeviceInfo(): Promise<DeviceInfo> {
    return SAMPLE_DEVICE;
  }

  async getShizukuStatus(): Promise<ShizukuStatus> {
    return { ...this.shizukuStatus, lastCheckedAt: Date.now() };
  }

  async requestShizukuPermission(): Promise<ShizukuStatus> {
    this.shizukuStatus = {
      ...this.shizukuStatus,
      running: true,
      permissionGranted: true,
      connectionState: 'AUTHORIZED',
      privilegeLevel: 'ADB_SHELL',
      uid: 2000,
      serviceBound: true,
      lastCheckedAt: Date.now(),
      statusDetail: 'Sample mode: Simulated ADB Shell authorization (UID 2000).',
    };
    return this.shizukuStatus;
  }

  async reconnectShizuku(): Promise<ShizukuStatus> {
    return this.getShizukuStatus();
  }

  async getCapabilityMatrix(): Promise<DiagnosticCapability[]> {
    const shizukuReady = this.shizukuStatus.connectionState === 'AUTHORIZED';
    return [
      {
        id: 'DEVICE_INFO',
        name: 'Basic Device & OS Telemetry',
        description: 'Hardware model, API level, build ID, RAM, and storage metrics.',
        availability: 'AVAILABLE',
        requiresShizuku: false,
        requiresRoot: false,
        reason: 'Standard Android Build and ActivityManager APIs.',
      },
      {
        id: 'OWN_APP_LOGS',
        name: 'Own Application Logcat',
        description: 'Logs emitted by Bug Passport process itself.',
        availability: 'AVAILABLE',
        requiresShizuku: false,
        requiresRoot: false,
        reason: 'Allowed within standard Android UID sandbox.',
      },
      {
        id: 'SYSTEM_LOGCAT',
        name: 'System-Wide Logcat Buffers',
        description: 'Collect main, system, and crash logs across apps.',
        availability: shizukuReady ? 'AVAILABLE' : 'UNAVAILABLE',
        requiresShizuku: true,
        requiresRoot: false,
        reason: shizukuReady
          ? 'Authorized via Shizuku UserService.'
          : 'Requires running & authorized Shizuku (READ_LOGS is privileged).',
      },
      {
        id: 'APP_CRASH_EVIDENCE',
        name: 'System Crash & ANR Evidence',
        description: 'Inspect dropbox crash entries and crash buffer stack traces.',
        availability: shizukuReady ? 'AVAILABLE' : 'RESTRICTED',
        requiresShizuku: true,
        requiresRoot: false,
        reason: shizukuReady
          ? 'Readable via Shizuku shell privileges.'
          : 'Without Shizuku, only own-app crash records are accessible.',
      },
      {
        id: 'KERNEL_DMESG',
        name: 'Kernel Ring Buffer (dmesg)',
        description: 'Low-level kernel driver & SELinux audit messages.',
        availability: 'UNAVAILABLE',
        requiresShizuku: true,
        requiresRoot: true,
        reason: 'Unavailable without root / CAP_SYSLOG.',
      },
    ];
  }

  async getInstalledPackages(includeSystem: boolean): Promise<InstalledPackage[]> {
    return includeSystem
      ? this.packages
      : this.packages.filter(p => !p.isSystemApp);
  }

  async getSessions(): Promise<InvestigationSession[]> {
    return [...this.sessions].sort((a, b) => b.startedAtMs - a.startedAtMs);
  }

  async getSessionById(sessionId: string): Promise<InvestigationSession | null> {
    return this.sessions.find(s => s.id === sessionId) ?? null;
  }

  async startInvestigation(input: StartSessionInput): Promise<InvestigationSession> {
    const ts = Date.now();
    const id = `INV-${ts}`;
    const session: InvestigationSession = {
      id,
      title: input.title.trim() || 'Untitled Investigation',
      problemDescription: input.problemDescription.trim(),
      reproductionSteps: input.reproductionSteps.trim(),
      targetPackageName: input.targetPackageName,
      status: 'ACTIVE',
      startedAtMs: ts,
      endedAtMs: null,
      selectedSources: input.selectedSources,
      shizukuStateAtStart: this.shizukuStatus.connectionState,
      privilegeAtStart: this.shizukuStatus.privilegeLevel,
      logCount: 1,
      errorCount: 0,
      crashCount: 0,
      annotationCount: 0,
      collectionWarnings:
        this.shizukuStatus.connectionState !== 'AUTHORIZED'
          ? ['Shizuku unavailable at start; system-wide logs omitted.']
          : [],
      summary: 'Active investigation running.',
    };
    this.sessions.unshift(session);
    this.timeline.unshift({
      id: `tl-${ts}`,
      sessionId: id,
      timestampMs: ts,
      category: 'SESSION_STARTED',
      title: 'Investigation Started',
      description: `Sources: ${input.selectedSources.join(', ')}`,
      severity: 'INFO',
    });
    return session;
  }

  async stopInvestigation(sessionId: string): Promise<InvestigationSession> {
    const ts = Date.now();
    const idx = this.sessions.findIndex(s => s.id === sessionId);
    if (idx < 0) {
      throw new Error(`Session ${sessionId} not found`);
    }
    const updated: InvestigationSession = {
      ...this.sessions[idx],
      status: 'COMPLETED',
      endedAtMs: ts,
      summary: `Completed investigation with ${this.sessions[idx].logCount} collected logs.`,
    };
    this.sessions[idx] = updated;
    this.timeline.push({
      id: `tl-stop-${ts}`,
      sessionId,
      timestampMs: ts,
      category: 'SESSION_STOPPED',
      title: 'Investigation Stopped',
      description: 'Session finalized by user.',
      severity: 'INFO',
    });
    return updated;
  }

  async deleteInvestigation(sessionId: string): Promise<void> {
    this.sessions = this.sessions.filter(s => s.id !== sessionId);
    this.timeline = this.timeline.filter(t => t.sessionId !== sessionId);
    this.annotations = this.annotations.filter(a => a.sessionId !== sessionId);
    this.crashes = this.crashes.filter(c => c.sessionId !== sessionId);
  }

  async deleteAllInvestigations(): Promise<void> {
    this.sessions = [];
    this.timeline = [];
    this.annotations = [];
    this.crashes = [];
    this.logs = [];
  }

  async getLogsForSession(_sessionId: string | null): Promise<LogEntry[]> {
    return [...this.logs];
  }

  async clearVisibleLogs(_sessionId: string | null): Promise<void> {
    this.logs = [];
  }

  subscribeToLiveLogs(_listener: (batch: LogEntry[]) => void): () => void {
    return () => {};
  }

  subscribeToShizukuChanges(_listener: (status: ShizukuStatus) => void): () => void {
    return () => {};
  }

  subscribeToSessionChanges(
    _listener: (session: InvestigationSession) => void,
  ): () => void {
    return () => {};
  }

  async getCrashesForSession(sessionId: string | null): Promise<CrashEvidence[]> {
    return sessionId
      ? this.crashes.filter(c => c.sessionId === sessionId)
      : [...this.crashes];
  }

  async updateCrashAttribution(
    crashId: string,
    packageName: string,
  ): Promise<CrashEvidence | null> {
    const idx = this.crashes.findIndex(c => c.id === crashId);
    if (idx < 0) return null;
    this.crashes[idx] = { ...this.crashes[idx], packageName };
    return this.crashes[idx];
  }

  async getTimelineForSession(sessionId: string): Promise<TimelineEvent[]> {
    return this.timeline
      .filter(t => t.sessionId === sessionId)
      .sort((a, b) => a.timestampMs - b.timestampMs);
  }

  async getAnnotationsForSession(sessionId: string): Promise<UserAnnotation[]> {
    return this.annotations.filter(a => a.sessionId === sessionId);
  }

  async saveAnnotation(
    sessionId: string,
    note: string,
    annotationId?: string,
    linkedEventId?: string,
    screenshotUri?: string,
    screenshotLabel?: string,
  ): Promise<UserAnnotation> {
    const ts = Date.now();
    if (annotationId) {
      const idx = this.annotations.findIndex(a => a.id === annotationId);
      if (idx >= 0) {
        this.annotations[idx] = {
          ...this.annotations[idx],
          note,
          updatedAtMs: ts,
          linkedEventId,
          screenshotUri,
          screenshotLabel,
        };
        return this.annotations[idx];
      }
    }
    const created: UserAnnotation = {
      id: `ann-${ts}`,
      sessionId,
      timestampMs: ts,
      updatedAtMs: ts,
      note,
      linkedEventId,
      screenshotUri,
      screenshotLabel,
    };
    this.annotations.push(created);
    return created;
  }

  async deleteAnnotation(annotationId: string): Promise<void> {
    this.annotations = this.annotations.filter(a => a.id !== annotationId);
  }

  async pickScreenshotFromUser(): Promise<{ uri: string; label: string } | null> {
    return null;
  }

  async getRedactionConfig(): Promise<RedactionConfig> {
    return this.redactionConfig;
  }

  async saveRedactionConfig(config: RedactionConfig): Promise<void> {
    this.redactionConfig = config;
  }

  async previewRedaction(
    sessionId: string,
    config: RedactionConfig,
  ): Promise<RedactionPreviewResult> {
    const report = await this.generateReport(sessionId, config);
    const findings: RedactionFinding[] = [];
    let text = report.plainText;

    if (config.enabledCategories.AUTH_TOKEN) {
      text = text.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, m => {
        findings.push({
          id: `f-${findings.length + 1}`,
          category: 'AUTH_TOKEN',
          previewMasked: 'Bearer ***',
          originalLength: m.length,
          location: 'Logs',
          applied: true,
        });
        return '[REDACTED_TOKEN]';
      });
    }
    if (config.enabledCategories.EMAIL) {
      text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, m => {
        findings.push({
          id: `f-${findings.length + 1}`,
          category: 'EMAIL',
          previewMasked: '***@***',
          originalLength: m.length,
          location: 'Logs',
          applied: true,
        });
        return '[REDACTED_EMAIL]';
      });
    }
    if (config.enabledCategories.IP_ADDRESS) {
      text = text.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, m => {
        findings.push({
          id: `f-${findings.length + 1}`,
          category: 'IP_ADDRESS',
          previewMasked: '***.***.***',
          originalLength: m.length,
          location: 'Logs',
          applied: true,
        });
        return '[REDACTED_IP]';
      });
    }
    for (const term of config.customTerms) {
      if (term.trim()) {
        text = text.split(term).join('[REDACTED_CUSTOM]');
      }
    }

    return {
      redactedText: text,
      findings,
      totalReplacements: findings.length,
    };
  }

  async generateReport(
    sessionId: string,
    _config: RedactionConfig,
  ): Promise<GeneratedReport> {
    const session = (await this.getSessionById(sessionId)) ?? this.sessions[0];
    const logLines = this.logs
      .map(l => `${l.formattedTime} ${l.priority}/${l.tag}: ${l.message}`)
      .join('\n');
    const plainText = [
      `BUG PASSPORT REPORT`,
      `Report ID: BP-${session?.id ?? 'NONE'}`,
      `Session ID: ${session?.id ?? 'NONE'}`,
      `Title: ${session?.title ?? 'No session'}`,
      `Device: ${SAMPLE_DEVICE.manufacturer} ${SAMPLE_DEVICE.model} (Android ${SAMPLE_DEVICE.androidVersion})`,
      `---`,
      `[USER-PROVIDED DESCRIPTION]`,
      session?.problemDescription || 'None',
      `---`,
      `[DIRECTLY COLLECTED LOGS]`,
      logLines || 'No logs collected.',
    ].join('\n');

    return {
      reportId: `BP-${session?.id ?? Date.now()}`,
      sessionId: session?.id ?? sessionId,
      title: session?.title ?? 'Diagnostic Report',
      createdAtMs: Date.now(),
      plainText,
      jsonContent: JSON.stringify({ session, device: SAMPLE_DEVICE, logs: this.logs }, null, 2),
      redactionFindingsCount: 0,
      warnings: session?.collectionWarnings ?? [],
    };
  }

  async exportReport(
    sessionId: string,
    format: ExportFormat,
    _includeScreenshots: boolean,
    _config: RedactionConfig,
  ): Promise<ExportResult> {
    return {
      success: true,
      format,
      fileUri: null,
      fileName: `bug-passport-${sessionId}.${format.toLowerCase()}`,
      bytesWritten: 0,
      errorMessage: 'Sample mode: native SAF exporter connects in Phase 8/9.',
    };
  }

  async cancelExport(): Promise<void> {}

  async getRetentionSettings(): Promise<RetentionSettings> {
    return this.retentionSettings;
  }

  async saveRetentionSettings(settings: RetentionSettings): Promise<void> {
    this.retentionSettings = settings;
  }

  async runSelfDiagnostics(): Promise<string[]> {
    return [
      'Local-first mode: active (0 network endpoints configured)',
      'Repository mode: isolated test/preview store',
    ];
  }

  async getAppState(): Promise<PersistedAppState> {
    const active = this.sessions.find(s => s.status === 'ACTIVE');
    return {
      hasCompletedOnboarding: this.onboardingCompleted,
      themeMode: this.themeMode,
      activeSessionId: active ? active.id : null,
    };
  }

  async setOnboardingCompleted(completed: boolean): Promise<void> {
    this.onboardingCompleted = completed;
  }

  async setThemeMode(mode: 'dark' | 'light'): Promise<void> {
    this.themeMode = mode;
  }

  async openShizukuApp(): Promise<boolean> {
    return false;
  }

  copyToClipboard(_text: string): void {}
}
