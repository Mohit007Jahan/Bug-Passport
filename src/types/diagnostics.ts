export type ShizukuConnectionState =
  | 'NOT_INSTALLED'
  | 'NOT_RUNNING'
  | 'PERMISSION_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'AUTHORIZED';

export type PrivilegeLevel = 'NONE' | 'ADB_SHELL' | 'ROOT';

export interface ShizukuStatus {
  installed: boolean;
  running: boolean;
  permissionGranted: boolean;
  connectionState: ShizukuConnectionState;
  privilegeLevel: PrivilegeLevel;
  uid: number | null;
  shizukuVersion: number | null;
  serviceBound: boolean;
  lastCheckedAt: number;
  statusDetail: string;
}

export type CapabilityAvailability =
  | 'AVAILABLE'
  | 'RESTRICTED'
  | 'UNAVAILABLE';

export interface DiagnosticCapability {
  id: string;
  name: string;
  description: string;
  availability: CapabilityAvailability;
  requiresShizuku: boolean;
  requiresRoot: boolean;
  reason: string;
}

export interface DeviceInfo {
  manufacturer: string;
  brand: string;
  model: string;
  device: string;
  androidVersion: string;
  apiLevel: number;
  buildId: string;
  buildFingerprint: string;
  securityPatch: string;
  abis: string[];
  totalRamBytes: number;
  availableRamBytes: number;
  totalStorageBytes: number;
  availableStorageBytes: number;
  appVersionName: string;
  appVersionCode: number;
}

export interface InstalledPackage {
  packageName: string;
  appName: string;
  versionName: string;
  versionCode: number;
  isSystemApp: boolean;
  uid: number;
}

export type LogPriority = 'V' | 'D' | 'I' | 'W' | 'E' | 'F';

export interface LogEntry {
  id: string;
  timestampMs: number;
  formattedTime: string;
  pid: number;
  tid: number;
  priority: LogPriority;
  tag: string;
  message: string;
  buffer: string;
  rawLine?: string;
}

export type CrashCategory =
  | 'JAVA_EXCEPTION'
  | 'KOTLIN_EXCEPTION'
  | 'FATAL_ERROR'
  | 'NATIVE_CRASH'
  | 'ANR'
  | 'PROCESS_TERMINATION'
  | 'UNKNOWN';

export type EvidenceConfidence = 'CONFIRMED' | 'POSSIBLE' | 'UNKNOWN';

export interface CrashEvidence {
  id: string;
  sessionId: string;
  packageName: string | null;
  processName: string | null;
  timestampMs: number;
  category: CrashCategory;
  title: string;
  stackTrace: string;
  contextLogs: string[];
  confidence: EvidenceConfidence;
  confidenceReason: string;
  missingInformation: string[];
}

export type TimelineCategory =
  | 'SESSION_STARTED'
  | 'SESSION_STOPPED'
  | 'CRASH_DETECTED'
  | 'ERROR_DETECTED'
  | 'SHIZUKU_DISCONNECTED'
  | 'SOURCE_UNAVAILABLE'
  | 'APP_SELECTED'
  | 'ANNOTATION_ADDED'
  | 'EXPORT_CREATED';

export type TimelineSeverity = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

export interface TimelineEvent {
  id: string;
  sessionId: string;
  timestampMs: number;
  category: TimelineCategory;
  title: string;
  description: string;
  severity: TimelineSeverity;
  evidenceRefId?: string;
  metadata?: Record<string, string>;
}

export interface UserAnnotation {
  id: string;
  sessionId: string;
  timestampMs: number;
  updatedAtMs: number;
  note: string;
  linkedEventId?: string;
  screenshotUri?: string;
  screenshotLabel?: string;
}

export type InvestigationStatus = 'ACTIVE' | 'STOPPED' | 'COMPLETED' | 'ERROR';

export type DiagnosticSourceId =
  | 'DEVICE_INFO'
  | 'OWN_LOGS'
  | 'SYSTEM_LOGCAT'
  | 'CRASH_BUFFER'
  | 'PACKAGE_INVENTORY';

export interface InvestigationSession {
  id: string;
  title: string;
  problemDescription: string;
  reproductionSteps: string;
  targetPackageName: string | null;
  status: InvestigationStatus;
  startedAtMs: number;
  endedAtMs: number | null;
  selectedSources: DiagnosticSourceId[];
  shizukuStateAtStart: ShizukuConnectionState;
  privilegeAtStart: PrivilegeLevel;
  logCount: number;
  errorCount: number;
  crashCount: number;
  annotationCount: number;
  collectionWarnings: string[];
  summary: string;
}

export type RedactionCategory =
  | 'EMAIL'
  | 'PHONE'
  | 'IP_ADDRESS'
  | 'AUTH_TOKEN'
  | 'API_KEY'
  | 'PASSWORD'
  | 'SESSION_ID'
  | 'PERSONAL_PATH';

export interface RedactionConfig {
  enabledCategories: Record<RedactionCategory, boolean>;
  customTerms: string[];
}

export interface RedactionFinding {
  id: string;
  category: RedactionCategory;
  previewMasked: string;
  originalLength: number;
  location: string;
  applied: boolean;
}

export interface RedactionPreviewResult {
  redactedText: string;
  findings: RedactionFinding[];
  totalReplacements: number;
}

export type ExportFormat = 'TXT' | 'JSON' | 'ZIP';

export interface GeneratedReport {
  reportId: string;
  sessionId: string;
  title: string;
  createdAtMs: number;
  plainText: string;
  jsonContent: string;
  redactionFindingsCount: number;
  warnings: string[];
}

export interface ExportResult {
  success: boolean;
  format: ExportFormat;
  fileUri: string | null;
  fileName: string;
  bytesWritten: number;
  errorMessage?: string;
}

export interface RetentionSettings {
  autoRetentionDays: number | null; // null = manual only
  keepExportCopies: boolean;
  persistBoundedLogs: boolean;
}

export interface PersistedAppState {
  hasCompletedOnboarding: boolean;
  themeMode: 'dark' | 'light';
  activeSessionId: string | null;
}
