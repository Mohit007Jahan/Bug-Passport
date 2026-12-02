import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ScreenContainer } from '../../components/ScreenContainer';
import {
  ActionButton,
  DiagnosticCard,
  ErrorState,
  LoadingState,
  MetadataRow,
  SectionHeader,
  StatusBadge,
} from '../../design-system/Primitives';
import { AppConfig } from '../../config/env';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { Spacing, Typography } from '../../theme/tokens';
import { BugPassportLogo } from '../../components/BugPassportLogo';

export function AboutDiagnosticsScreen() {
  const { colors } = useTheme();
  const { repository } = useDiagnostics();
  const [checks, setChecks] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runChecks = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      const res = await repository.runSelfDiagnostics();
      setChecks(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Self-diagnostics failed.');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    runChecks();
  }, [runChecks]);

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Running internal self-diagnostics..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
        <ErrorState message={error} onRetry={runChecks} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <DiagnosticCard accentTop>
        <View style={styles.brandHeader}>
          <BugPassportLogo size={52} />
          <View style={styles.brandTextWrap}>
            <StatusBadge label="LOCAL-FIRST STUDIO" tone="success" />
            <Text style={[Typography.h1, { color: colors.textPrimary }]}>
              {AppConfig.appName}
            </Text>
          </View>
        </View>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          Android diagnostic studio engineered for evidence-based bug reporting
          with zero cloud telemetry.
        </Text>
        <MetadataRow label="Package ID" value={AppConfig.packageId} mono />
        <MetadataRow label="Version" value={AppConfig.version} mono />
        <MetadataRow
          label="Default Ring Buffer"
          value={`${AppConfig.defaultLogRingBufferSize} lines`}
          mono
        />
      </DiagnosticCard>

      <SectionHeader title="Internal Verification Checks" />
      <DiagnosticCard>
        {checks.map((line, i) => (
          <View key={`chk-${i}`}>
            <Text style={[Typography.monoSmall, { color: colors.textPrimary }]}>
              ✓ {line}
            </Text>
          </View>
        ))}
        <ActionButton
          label="Re-run Self Diagnostics"
          variant="secondary"
          onPress={runChecks}
        />
      </DiagnosticCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  brandTextWrap: {
    flex: 1,
    gap: 4,
  },
});
