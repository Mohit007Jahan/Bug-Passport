import { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  DashboardTab: undefined;
  InvestigationsTab: undefined;
  LiveLogsTab: { sessionId?: string } | undefined;
  ReportsTab: { sessionId?: string } | undefined;
  SettingsTab: undefined;
};

export type RootStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  ShizukuSetup: undefined;
  CapabilityCenter: undefined;
  StartInvestigation: undefined;
  ActiveInvestigation: { sessionId: string };
  CrashDetails: { crashId: string; sessionId: string };
  Timeline: { sessionId: string };
  AnnotationEditor: { sessionId: string; annotationId?: string; linkedEventId?: string };
  InvestigationDetails: { sessionId: string };
  ReportPreview: { sessionId: string; reportId?: string };
  Export: { sessionId: string; reportId?: string };
  PrivacyControls: undefined;
  AboutDiagnostics: undefined;
};
