import React from 'react';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  Activity,
  FileText,
  FolderSearch,
  Settings,
  Terminal,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { MainTabParamList, RootStackParamList } from './types';

import { SplashScreen } from '../features/onboarding/SplashScreen';
import { OnboardingScreen } from '../features/onboarding/OnboardingScreen';
import { ShizukuSetupScreen } from '../features/shizuku/ShizukuSetupScreen';
import { CapabilityCenterScreen } from '../features/shizuku/CapabilityCenterScreen';
import { DashboardScreen } from '../features/dashboard/DashboardScreen';
import { StartInvestigationScreen } from '../features/investigations/StartInvestigationScreen';
import { ActiveInvestigationScreen } from '../features/investigations/ActiveInvestigationScreen';
import { InvestigationsScreen } from '../features/investigations/InvestigationsScreen';
import { InvestigationDetailsScreen } from '../features/investigations/InvestigationDetailsScreen';
import { LiveLogsScreen } from '../features/logs/LiveLogsScreen';
import { CrashDetailsScreen } from '../features/crashes/CrashDetailsScreen';
import { TimelineScreen } from '../features/timeline/TimelineScreen';
import { AnnotationEditorScreen } from '../features/timeline/AnnotationEditorScreen';
import { ReportPreviewScreen } from '../features/reports/ReportPreviewScreen';
import { ExportScreen } from '../features/reports/ExportScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { PrivacyControlsScreen } from '../features/privacy/PrivacyControlsScreen';
import { AboutDiagnosticsScreen } from '../features/settings/AboutDiagnosticsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const renderDashboardIcon = ({ color, size }: { color: string; size: number }) => (
  <Activity size={size} color={color} />
);
const renderInvestigationsIcon = ({ color, size }: { color: string; size: number }) => (
  <FolderSearch size={size} color={color} />
);
const renderLiveLogsIcon = ({ color, size }: { color: string; size: number }) => (
  <Terminal size={size} color={color} />
);
const renderReportsIcon = ({ color, size }: { color: string; size: number }) => (
  <FileText size={size} color={color} />
);
const renderSettingsIcon = ({ color, size }: { color: string; size: number }) => (
  <Settings size={size} color={color} />
);

function MainTabs() {
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700' },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
      }}>
      <Tab.Screen
        name="DashboardTab"
        component={DashboardScreen}
        options={{
          title: 'Dashboard',
          tabBarIcon: renderDashboardIcon,
        }}
      />
      <Tab.Screen
        name="InvestigationsTab"
        component={InvestigationsScreen}
        options={{
          title: 'Investigations',
          tabBarIcon: renderInvestigationsIcon,
        }}
      />
      <Tab.Screen
        name="LiveLogsTab"
        component={LiveLogsScreen}
        options={{
          title: 'Live Logs',
          tabBarIcon: renderLiveLogsIcon,
        }}
      />
      <Tab.Screen
        name="ReportsTab"
        component={ReportPreviewScreen}
        options={{
          title: 'Reports',
          tabBarIcon: renderReportsIcon,
        }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          tabBarIcon: renderSettingsIcon,
        }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator({
  initialRouteName = 'Splash',
}: {
  initialRouteName?: keyof RootStackParamList;
}) {
  const { mode, colors } = useTheme();

  const navTheme =
    mode === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            primary: colors.accent,
            background: colors.background,
            card: colors.surface,
            text: colors.textPrimary,
            border: colors.border,
            notification: colors.accent,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            primary: colors.accent,
            background: colors.background,
            card: colors.surface,
            text: colors.textPrimary,
            border: colors.border,
            notification: colors.accent,
          },
        };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        initialRouteName={initialRouteName}
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.textPrimary,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen
          name="Splash"
          component={SplashScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Onboarding"
          component={OnboardingScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="ShizukuSetup"
          component={ShizukuSetupScreen}
          options={{ title: 'Shizuku Setup' }}
        />
        <Stack.Screen
          name="CapabilityCenter"
          component={CapabilityCenterScreen}
          options={{ title: 'Capability Center' }}
        />
        <Stack.Screen
          name="StartInvestigation"
          component={StartInvestigationScreen}
          options={{ title: 'Start Investigation' }}
        />
        <Stack.Screen
          name="ActiveInvestigation"
          component={ActiveInvestigationScreen}
          options={{ title: 'Active Investigation' }}
        />
        <Stack.Screen
          name="InvestigationDetails"
          component={InvestigationDetailsScreen}
          options={{ title: 'Investigation Summary' }}
        />
        <Stack.Screen
          name="CrashDetails"
          component={CrashDetailsScreen}
          options={{ title: 'Crash Investigation' }}
        />
        <Stack.Screen
          name="Timeline"
          component={TimelineScreen}
          options={{ title: 'Diagnostic Timeline' }}
        />
        <Stack.Screen
          name="AnnotationEditor"
          component={AnnotationEditorScreen}
          options={{ title: 'Annotation Editor' }}
        />
        <Stack.Screen
          name="ReportPreview"
          component={ReportPreviewScreen}
          options={{ title: 'Report & Redaction Preview' }}
        />
        <Stack.Screen
          name="Export"
          component={ExportScreen}
          options={{ title: 'Export Bug Report' }}
        />
        <Stack.Screen
          name="PrivacyControls"
          component={PrivacyControlsScreen}
          options={{ title: 'Privacy & Retention' }}
        />
        <Stack.Screen
          name="AboutDiagnostics"
          component={AboutDiagnosticsScreen}
          options={{ title: 'About & Diagnostics' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
