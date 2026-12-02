import React, { useCallback } from 'react';
import { StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { DiagnosticProvider, useDiagnostics } from './src/repositories/DiagnosticContext';
import { DiagnosticRepository } from './src/repositories/DiagnosticRepository';
import { AppNavigator } from './src/navigation/AppNavigator';
import { RootStackParamList } from './src/navigation/types';
import { ThemeMode } from './src/theme/tokens';

function ThemedRoot({
  initialRouteName,
}: {
  initialRouteName?: keyof RootStackParamList;
}) {
  const { mode } = useTheme();
  return (
    <>
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      />
      <AppNavigator initialRouteName={initialRouteName} />
    </>
  );
}

function PersistentThemeShell({
  initialRouteName,
}: {
  initialRouteName?: keyof RootStackParamList;
}) {
  const { repository } = useDiagnostics();
  const handleModeChange = useCallback(
    (nextMode: ThemeMode) => {
      repository.setThemeMode(nextMode).catch(() => {});
    },
    [repository],
  );

  return (
    <ThemeProvider initialMode="dark" onModeChange={handleModeChange}>
      <ThemedRoot initialRouteName={initialRouteName} />
    </ThemeProvider>
  );
}

export default function App({
  repository,
  initialRouteName = 'Splash',
  initialOnboardingCompleted = false,
}: {
  repository?: DiagnosticRepository;
  initialRouteName?: keyof RootStackParamList;
  initialOnboardingCompleted?: boolean;
}) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ErrorBoundary>
          <DiagnosticProvider
            repository={repository}
            initialOnboardingCompleted={initialOnboardingCompleted}>
            <PersistentThemeShell initialRouteName={initialRouteName} />
          </DiagnosticProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
