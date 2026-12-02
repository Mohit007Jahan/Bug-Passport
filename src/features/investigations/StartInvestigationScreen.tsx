import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckSquare, Square } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AppPickerModal } from '../../components/AppPickerModal';
import {
  ActionButton,
  DiagnosticCard,
  ErrorState,
  LoadingState,
  SectionHeader,
  StatusBadge,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import {
  DiagnosticSourceId,
  InstalledPackage,
  RetentionSettings,
  ShizukuStatus,
} from '../../types/diagnostics';
import { Radii, Spacing, Typography } from '../../theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'StartInvestigation'>;

const SOURCES: { id: DiagnosticSourceId; label: string; detail: string }[] = [
  {
    id: 'DEVICE_INFO',
    label: 'Device & OS Metadata',
    detail: 'Model, Android version, API level, build ID, memory & storage.',
  },
  {
    id: 'OWN_LOGS',
    label: 'Own Application Logs',
    detail: 'Standard sandbox logcat stream for Bug Passport.',
  },
  {
    id: 'SYSTEM_LOGCAT',
    label: 'System-Wide Logcat (Shizuku)',
    detail: 'Main/system/events buffers when Shizuku is running & authorized.',
  },
  {
    id: 'CRASH_BUFFER',
    label: 'Crash & ANR Evidence (Shizuku)',
    detail: 'Crash buffer & dropbox traces when permitted.',
  },
  {
    id: 'PACKAGE_INVENTORY',
    label: 'Target Package Metadata',
    detail: 'App version & package details for the selected target app.',
  },
];

export function StartInvestigationScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { repository, setActiveSessionId } = useDiagnostics();

  const [title, setTitle] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [reproductionSteps, setReproductionSteps] = useState('');
  const [targetPackage, setTargetPackage] = useState<InstalledPackage | null>(null);
  const [packages, setPackages] = useState<InstalledPackage[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);

  const [selectedSources, setSelectedSources] = useState<DiagnosticSourceId[]>([
    'DEVICE_INFO',
    'OWN_LOGS',
    'SYSTEM_LOGCAT',
    'CRASH_BUFFER',
  ]);
  const [consentChecked, setConsentChecked] = useState(false);
  const [shizuku, setShizuku] = useState<ShizukuStatus | null>(null);
  const [retention, setRetention] = useState<RetentionSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [shiz, ret] = await Promise.all([
          repository.getShizukuStatus(),
          repository.getRetentionSettings(),
        ]);
        if (!active) return;
        setShizuku(shiz);
        setRetention(ret);
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : 'Unable to prepare session.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [repository]);

  const handleOpenPicker = async () => {
    setPickerVisible(true);
    if (packages.length > 0 || packagesLoading) return;
    setPackagesLoading(true);
    try {
      const pkgs = await repository.getInstalledPackages(false);
      setPackages(pkgs);
    } catch {
      // Picker still shows System-wide fallback option cleanly
    } finally {
      setPackagesLoading(false);
    }
  };

  const toggleSource = (id: DiagnosticSourceId) => {
    setSelectedSources(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id],
    );
  };

  const handleStart = async () => {
    if (!consentChecked || selectedSources.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const session = await repository.startInvestigation({
        title: title.trim() || 'Diagnostic Investigation',
        problemDescription,
        reproductionSteps,
        targetPackageName: targetPackage?.packageName ?? null,
        selectedSources,
      });
      setActiveSessionId(session.id);
      navigation.replace('ActiveInvestigation', { sessionId: session.id });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start investigation.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Checking diagnostic sources and consent settings..." />
      </ScreenContainer>
    );
  }

  if (error && !shizuku) {
    return (
      <ScreenContainer>
        <ErrorState message={error} />
      </ScreenContainer>
    );
  }

  const shizukuNeeded =
    selectedSources.includes('SYSTEM_LOGCAT') ||
    selectedSources.includes('CRASH_BUFFER');
  const shizukuReady = shizuku?.connectionState === 'AUTHORIZED';

  return (
    <ScreenContainer>
      {error ? (
        <WarningBanner tone="error" title="Could Not Start Session" message={error} />
      ) : null}

      <SectionHeader title="Investigation Details" />
      <DiagnosticCard>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Investigation Title
        </Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. App freezes after switching Wi-Fi"
          placeholderTextColor={colors.textMuted}
          style={[
            Typography.body,
            styles.input,
            {
              backgroundColor: colors.surfaceInset,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />

        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Problem Description (Optional)
        </Text>
        <TextInput
          value={problemDescription}
          onChangeText={setProblemDescription}
          multiline
          placeholder="Describe what happened..."
          placeholderTextColor={colors.textMuted}
          style={[
            Typography.body,
            styles.multiline,
            {
              backgroundColor: colors.surfaceInset,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />

        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Reproduction Steps (Optional)
        </Text>
        <TextInput
          value={reproductionSteps}
          onChangeText={setReproductionSteps}
          multiline
          placeholder={'1. Open screen...\n2. Tap button...'}
          placeholderTextColor={colors.textMuted}
          style={[
            Typography.body,
            styles.multiline,
            {
              backgroundColor: colors.surfaceInset,
              borderColor: colors.border,
              color: colors.textPrimary,
            },
          ]}
        />

        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Target App / Process (Optional)
        </Text>
        <ActionButton
          label={
            targetPackage
              ? `${targetPackage.appName} (${targetPackage.packageName})`
              : 'Select Target App (or System-wide)'
          }
          variant="secondary"
          onPress={handleOpenPicker}
        />
      </DiagnosticCard>

      <SectionHeader title="Diagnostic Sources" />
      <DiagnosticCard>
        {SOURCES.map(src => {
          const checked = selectedSources.includes(src.id);
          return (
            <Pressable
              key={src.id}
              onPress={() => toggleSource(src.id)}
              style={[styles.sourceRow, { borderBottomColor: colors.borderSubtle }]}>
              {checked ? (
                <CheckSquare size={18} color={colors.accent} />
              ) : (
                <Square size={18} color={colors.textMuted} />
              )}
              <View style={styles.sourceText}>
                <Text style={[Typography.h3, { color: colors.textPrimary }]}>
                  {src.label}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {src.detail}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </DiagnosticCard>

      {shizukuNeeded && !shizukuReady ? (
        <WarningBanner
          tone="warning"
          title="Shizuku Is Not Authorized"
          message="System-wide logcat and crash buffers require Shizuku. The session will still start with available local sources and record a source-unavailable warning."
        />
      ) : null}

      <SectionHeader title="Explicit Collection Consent" />
      <DiagnosticCard>
        <StatusBadge label="CONSENT REQUIRED" tone="metadata" />
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          • What is collected: Selected device metadata and bounded diagnostic log/crash events.
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          • Why: To correlate errors, crashes, and your notes into a local bug report.
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          • Sensitive info warning: Android logs may contain tokens, emails, IP addresses, or paths. Redaction runs before export, not before capture.
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          • Retention:{' '}
          {retention?.autoRetentionDays
            ? `Stored locally for up to ${retention.autoRetentionDays} days (editable in Privacy Controls).`
            : 'Stored locally until you delete it manually.'}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          • Stopping collection: Tap Stop Investigation at any time or use the persistent notification action.
        </Text>

        <View style={styles.consentSwitch}>
          <Switch
            testID="consent-switch"
            value={consentChecked}
            onValueChange={setConsentChecked}
            trackColor={{ false: colors.border, true: colors.accent }}
          />
          <Text style={[Typography.h3, styles.consentLabel, { color: colors.textPrimary }]}>
            I consent to local diagnostic collection for this session
          </Text>
        </View>
      </DiagnosticCard>

      <ActionButton
        testID="submit-start-investigation"
        label="Start Investigation"
        disabled={!consentChecked || selectedSources.length === 0}
        loading={submitting}
        onPress={handleStart}
      />

      <AppPickerModal
        visible={pickerVisible}
        packages={packages}
        loading={packagesLoading}
        selectedPackageName={targetPackage?.packageName ?? null}
        onSelect={setTargetPackage}
        onClose={() => setPickerVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  multiline: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  sourceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sourceText: {
    flex: 1,
    gap: 2,
  },
  consentSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  consentLabel: {
    flex: 1,
  },
});
