import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { AppPickerModal } from '../../components/AppPickerModal';
import {
  ActionButton,
  DiagnosticCard,
  ErrorState,
  LoadingState,
  MetadataRow,
  SectionHeader,
  StatusBadge,
  StatusTone,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { CrashEvidence, InstalledPackage } from '../../types/diagnostics';
import { Spacing, Typography } from '../../theme/tokens';
import { formatTimestamp } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'CrashDetails'>;

export function CrashDetailsScreen({ route }: Props) {
  const { crashId, sessionId } = route.params;
  const { colors } = useTheme();
  const { repository } = useDiagnostics();

  const [crash, setCrash] = useState<CrashEvidence | null>(null);
  const [packages, setPackages] = useState<InstalledPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const crashes = await repository.getCrashesForSession(sessionId);
      setCrash(crashes.find(c => c.id === crashId) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load crash details.');
    } finally {
      setLoading(false);
    }
  }, [crashId, repository, sessionId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleOpenPicker = async () => {
    setPickerVisible(true);
    if (packages.length > 0 || packagesLoading) return;
    setPackagesLoading(true);
    try {
      const pkgs = await repository.getInstalledPackages(true);
      setPackages(pkgs);
    } catch {
      // Picker still permits manual selection/close cleanly
    } finally {
      setPackagesLoading(false);
    }
  };

  const handleManualAttribution = async (pkg: InstalledPackage | null) => {
    if (!crash || !pkg) return;
    try {
      const updated = await repository.updateCrashAttribution(
        crash.id,
        pkg.packageName,
      );
      if (updated) {
        setCrash(updated);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update package attribution.');
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Analyzing crash evidence..." />
      </ScreenContainer>
    );
  }

  if (error || !crash) {
    return (
      <ScreenContainer>
        <ErrorState message={error ?? 'Crash record not found.'} onRetry={load} />
      </ScreenContainer>
    );
  }

  const confidenceTone: StatusTone =
    crash.confidence === 'CONFIRMED'
      ? 'error'
      : crash.confidence === 'POSSIBLE'
      ? 'warning'
      : 'neutral';

  const confidenceLabel =
    crash.confidence === 'CONFIRMED'
      ? 'CONFIRMED OBSERVATION'
      : crash.confidence === 'POSSIBLE'
      ? 'POSSIBLE EXPLANATION'
      : 'UNKNOWN';

  return (
    <ScreenContainer>
      <DiagnosticCard>
        <View style={styles.rowBetween}>
          <StatusBadge label={confidenceLabel} tone={confidenceTone} />
          <Text style={[Typography.monoSmall, { color: colors.metadata }]}>
            {crash.category}
          </Text>
        </View>
        <Text style={[Typography.h2, { color: colors.textPrimary }]}>
          {crash.title}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          {crash.confidenceReason}
        </Text>
        <MetadataRow label="Timestamp" value={formatTimestamp(crash.timestampMs)} mono />
        <MetadataRow
          label="Suspected Package"
          value={crash.packageName ?? 'Uncertain / Unattributed'}
          mono
        />
        <MetadataRow
          label="Process"
          value={crash.processName ?? 'Unknown'}
          mono
        />
        <MetadataRow label="Session ID" value={crash.sessionId} mono />

        <ActionButton
          label="Manually Select Suspected App"
          variant="secondary"
          onPress={handleOpenPicker}
        />
      </DiagnosticCard>

      {crash.missingInformation.length > 0 ? (
        <WarningBanner
          tone="warning"
          title="Missing Information & Historical Limits"
          message={crash.missingInformation.join('\n')}
        />
      ) : null}

      <SectionHeader title="Observed Stack Trace" />
      <DiagnosticCard
        style={{ backgroundColor: colors.surfaceInset }}>
        <Text selectable style={[Typography.monoSmall, { color: colors.textPrimary }]}>
          {crash.stackTrace || 'No stack trace captured in available buffers.'}
        </Text>
      </DiagnosticCard>

      <SectionHeader title="Relevant Log Context" />
      <DiagnosticCard style={{ backgroundColor: colors.surfaceInset }}>
        {crash.contextLogs.length === 0 ? (
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            No surrounding context lines recorded.
          </Text>
        ) : (
          crash.contextLogs.map((line, i) => (
            <View
              key={`${crash.id}-ctx-${i}`}
              style={[styles.ctxLine, { borderBottomColor: colors.borderSubtle }]}>
              <Text selectable style={[Typography.monoSmall, { color: colors.textSecondary }]}>
                {line}
              </Text>
            </View>
          ))
        )}
      </DiagnosticCard>

      <AppPickerModal
        visible={pickerVisible}
        packages={packages}
        loading={packagesLoading}
        selectedPackageName={crash.packageName}
        onSelect={handleManualAttribution}
        onClose={() => setPickerVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  ctxLine: {
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
