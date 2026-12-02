import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock, Shield, Terminal } from 'lucide-react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import {
  ActionButton,
  DiagnosticCard,
  StatusBadge,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { Radii, Spacing, Typography } from '../../theme/tokens';
import { BugPassportLogo } from '../../components/BugPassportLogo';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

const STEPS = [
  {
    badge: 'PRINCIPLE 01 · EVIDENCE FIRST',
    title: 'Observed Facts Over Guesswork',
    body: 'Bug Passport records real device telemetry, system logs, stack traces, and your timestamped notes—clearly separating confirmed observations from possible explanations.',
    icon: Terminal,
  },
  {
    badge: 'PRINCIPLE 02 · SHIZUKU HONESTY',
    title: 'Elevated Diagnostics Without Root',
    body: 'Connect Shizuku via Wireless Debugging when you need system-wide logcat or crash buffers. If Shizuku is unavailable, Bug Passport reports limitations honestly and never fakes results.',
    icon: Shield,
  },
  {
    badge: 'PRINCIPLE 03 · LOCAL PRIVACY',
    title: 'Zero Cloud. Explicit Consent.',
    body: 'Everything stays on your device. Investigations require explicit consent, show an active notification, and run automatic redaction preview before export.',
    icon: Lock,
  },
];

export function OnboardingScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { completeOnboarding } = useDiagnostics();
  const [stepIndex, setStepIndex] = useState(0);

  const current = STEPS[stepIndex];
  const IconComp = current.icon;
  const isLast = stepIndex === STEPS.length - 1;

  const finish = (toShizuku: boolean) => {
    completeOnboarding();
    if (toShizuku) {
      navigation.reset({
        index: 1,
        routes: [{ name: 'MainTabs' }, { name: 'ShizukuSetup' }],
      });
    } else {
      navigation.replace('MainTabs');
    }
  };

  return (
    <ScreenContainer safeTop safeBottom contentContainerStyle={styles.container}>
      <View style={styles.top}>
        <View style={styles.brandRow}>
          <BugPassportLogo size={36} />
          <View style={styles.brandText}>
            <Text style={[Typography.h2, { color: colors.textPrimary }]}>
              Bug Passport
            </Text>
            <Text style={[Typography.label, { color: colors.textMuted }]}>
              STEP {stepIndex + 1} OF {STEPS.length}
            </Text>
          </View>
        </View>
        <View style={styles.progressRow}>
          {STEPS.map((s, idx) => (
            <View
              key={s.badge}
              style={[
                styles.progressBar,
                {
                  backgroundColor:
                    idx <= stepIndex ? colors.accent : colors.border,
                },
              ]}
            />
          ))}
        </View>
        <DiagnosticCard accentTop style={styles.heroCard}>
          <StatusBadge label={current.badge} tone="accent" />
          <View
            style={[
              styles.iconWell,
              {
                backgroundColor: colors.accentSubtle,
                borderColor: colors.border,
              },
            ]}>
            <IconComp size={28} color={colors.accent} />
          </View>
          <Text style={[Typography.h1, { color: colors.textPrimary }]}>
            {current.title}
          </Text>
          <Text style={[Typography.body, { color: colors.textSecondary }]}>
            {current.body}
          </Text>
        </DiagnosticCard>
      </View>

      <View style={styles.actions}>
        {isLast ? (
          <>
            <ActionButton
              label="Enter Diagnostic Studio"
              onPress={() => finish(false)}
            />
            <ActionButton
              label="Configure Shizuku First"
              variant="secondary"
              onPress={() => finish(true)}
            />
          </>
        ) : (
          <>
            <ActionButton
              label="Continue"
              onPress={() => setStepIndex(i => i + 1)}
            />
            <ActionButton
              label="Skip Walkthrough"
              variant="ghost"
              onPress={() => finish(false)}
            />
          </>
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingVertical: Spacing.xl,
  },
  top: {
    gap: Spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  brandText: {
    gap: 2,
  },
  progressRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  progressBar: {
    flex: 1,
    height: 4,
    borderRadius: Radii.pill,
  },
  heroCard: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  iconWell: {
    width: 56,
    height: 56,
    borderRadius: Radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    gap: Spacing.sm,
  },
});
