import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { Spacing, Typography } from '../../theme/tokens';
import { StatusBadge } from '../../design-system/Primitives';
import { BugPassportLogo } from '../../components/BugPassportLogo';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export function SplashScreen({ navigation }: Props) {
  const { colors, setMode } = useTheme();
  const {
    repository,
    hasCompletedOnboarding,
    setHasCompletedOnboardingState,
    setActiveSessionId,
  } = useDiagnostics();
  const initialCompletedRef = useRef(hasCompletedOnboarding);

  useEffect(() => {
    let active = true;
    const minDelay = new Promise<void>(resolve => setTimeout(resolve, 250));

    (async () => {
      try {
        const [appState] = await Promise.all([
          repository.getAppState(),
          minDelay,
        ]);
        if (!active) return;
        setMode(appState.themeMode);
        const completed =
          initialCompletedRef.current || appState.hasCompletedOnboarding;
        setHasCompletedOnboardingState(completed);
        setActiveSessionId(appState.activeSessionId);

        if (!completed) {
          navigation.replace('Onboarding');
        } else if (appState.activeSessionId) {
          navigation.reset({
            index: 1,
            routes: [
              { name: 'MainTabs' },
              {
                name: 'ActiveInvestigation',
                params: { sessionId: appState.activeSessionId },
              },
            ],
          });
        } else {
          navigation.replace('MainTabs');
        }
      } catch {
        await minDelay;
        if (!active) return;
        navigation.replace(
          initialCompletedRef.current ? 'MainTabs' : 'Onboarding',
        );
      }
    })();

    return () => {
      active = false;
    };
  }, [
    navigation,
    repository,
    setActiveSessionId,
    setHasCompletedOnboardingState,
    setMode,
  ]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.logoWrap}>
        <BugPassportLogo size={84} />
        <Text style={[Typography.h1, { color: colors.textPrimary, marginTop: Spacing.xs }]}>
          Bug Passport
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Local-First Android Diagnostic Studio
        </Text>
      </View>
      <StatusBadge label="INITIALIZING PROBES" tone="accent" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
    padding: Spacing.xl,
  },
  logoWrap: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
});
