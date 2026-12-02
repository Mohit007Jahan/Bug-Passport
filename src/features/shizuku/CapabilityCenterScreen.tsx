import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import {
  ActionButton,
  DiagnosticCard,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  StatusTone,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { DiagnosticCapability } from '../../types/diagnostics';
import { Spacing, Typography } from '../../theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'CapabilityCenter'>;

export function CapabilityCenterScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { repository } = useDiagnostics();
  const [capabilities, setCapabilities] = useState<DiagnosticCapability[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      const list = await repository.getCapabilityMatrix();
      setCapabilities(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to inspect capabilities.');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Evaluating runtime diagnostic capabilities..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer>
        <ErrorState message={error} onRetry={load} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <WarningBanner
        tone="accent"
        title="Verified Runtime Capabilities"
        message="Capabilities reflect live Android API restrictions, granted permissions, and current Shizuku authorization."
      />

      {capabilities.length === 0 ? (
        <EmptyState
          title="No Capabilities Reported"
          message="The native capability probe returned no items."
          actionLabel="Re-check"
          onAction={load}
        />
      ) : (
        capabilities.map(cap => {
          const tone: StatusTone =
            cap.availability === 'AVAILABLE'
              ? 'success'
              : cap.availability === 'RESTRICTED'
              ? 'warning'
              : 'error';
          return (
            <DiagnosticCard key={cap.id}>
              <View style={styles.row}>
                <Text style={[Typography.h3, styles.name, { color: colors.textPrimary }]}>
                  {cap.name}
                </Text>
                <StatusBadge label={cap.availability} tone={tone} />
              </View>
              <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                {cap.description}
              </Text>
              <Text style={[Typography.monoSmall, { color: colors.metadata }]}>
                {cap.reason}
              </Text>
            </DiagnosticCard>
          );
        })
      )}

      <ActionButton
        label="Manage Shizuku Connection"
        variant="secondary"
        onPress={() => navigation.navigate('ShizukuSetup')}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  name: {
    flex: 1,
  },
});
