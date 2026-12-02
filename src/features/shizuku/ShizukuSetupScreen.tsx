import React, { useCallback, useEffect, useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RefreshCw, ShieldCheck } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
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
import { ShizukuStatus } from '../../types/diagnostics';
import { Spacing, Typography } from '../../theme/tokens';

type Props = NativeStackScreenProps<RootStackParamList, 'ShizukuSetup'>;

export function ShizukuSetupScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { repository } = useDiagnostics();
  const [status, setStatus] = useState<ShizukuStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const next = await repository.getShizukuStatus();
      setStatus(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to probe Shizuku.');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    load();
    return repository.subscribeToShizukuChanges(next => setStatus(next));
  }, [load, repository]);

  const handleRequestPermission = async () => {
    setBusy(true);
    try {
      const next = await repository.requestShizukuPermission();
      setStatus(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Permission request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReconnect = async () => {
    setBusy(true);
    try {
      const next = await repository.reconnectShizuku();
      setStatus(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reconnect failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Probing Shizuku binder state..." />
      </ScreenContainer>
    );
  }

  if (error || !status) {
    return (
      <ScreenContainer>
        <ErrorState message={error ?? 'Shizuku status unavailable.'} onRetry={load} />
      </ScreenContainer>
    );
  }

  const tone: StatusTone =
    status.connectionState === 'AUTHORIZED'
      ? 'success'
      : status.connectionState === 'NOT_INSTALLED' ||
        status.connectionState === 'PERMISSION_DENIED'
      ? 'error'
      : 'warning';

  return (
    <ScreenContainer>
      <DiagnosticCard>
        <View style={styles.headerRow}>
          <StatusBadge label={status.connectionState.replace(/_/g, ' ')} tone={tone} />
          <ShieldCheck size={20} color={colors.accent} />
        </View>
        <Text style={[Typography.h2, { color: colors.textPrimary }]}>
          Shizuku Service Connection
        </Text>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          {status.statusDetail}
        </Text>
        <MetadataRow label="Installed" value={status.installed ? 'Yes' : 'No'} />
        <MetadataRow label="Binder Running" value={status.running ? 'Active' : 'Stopped'} />
        <MetadataRow
          label="Authorization"
          value={status.permissionGranted ? 'Granted' : 'Not Granted'}
        />
        <MetadataRow
          label="Privilege Level"
          value={
            status.privilegeLevel === 'ROOT'
              ? 'Root (UID 0)'
              : status.privilegeLevel === 'ADB_SHELL'
              ? 'ADB Shell (UID 2000)'
              : 'Standard App Sandbox'
          }
        />
        <MetadataRow
          label="UserService Bound"
          value={status.serviceBound ? 'Bound (AIDL)' : 'Not Bound'}
        />

        <View style={styles.actions}>
          {status.running && status.connectionState !== 'AUTHORIZED' ? (
            <ActionButton
              label="Request Shizuku Authorization"
              onPress={handleRequestPermission}
              loading={busy}
            />
          ) : null}
          {status.installed && !status.running ? (
            <ActionButton
              label="Open Shizuku App"
              onPress={() => {
                repository.openShizukuApp().catch(() => {});
              }}
            />
          ) : null}
          <ActionButton
            label="Refresh / Reconnect Service"
            variant="secondary"
            icon={<RefreshCw size={16} color={colors.textPrimary} />}
            onPress={handleReconnect}
            loading={busy}
          />
          <ActionButton
            label="Open Capability Matrix"
            variant="ghost"
            onPress={() => navigation.navigate('CapabilityCenter')}
          />
        </View>
      </DiagnosticCard>

      <WarningBanner
        tone="accent"
        title="No Root Required"
        message="On Android 11+, Shizuku runs via built-in Wireless Debugging without needing a PC connection after initial pairing."
      />

      <SectionHeader
        title="First-Time Setup Guide"
        subtitle="Follow these steps if Shizuku is not yet running"
      />
      <DiagnosticCard>
        <Text style={[Typography.h3, { color: colors.textPrimary }]}>
          1. Install Official Shizuku App
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Install Shizuku from Google Play or GitHub releases (RikkaApps/Shizuku).
        </Text>
        <Text style={[Typography.h3, { color: colors.textPrimary }]}>
          2. Enable Wireless Debugging
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          In Android Settings → Developer Options, enable Wireless Debugging and pair Shizuku using the 6-digit pairing code.
        </Text>
        <Text style={[Typography.h3, { color: colors.textPrimary }]}>
          3. Start Shizuku & Authorize Bug Passport
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          Tap Start inside Shizuku, then return here and tap Request Shizuku Authorization.
        </Text>
      </DiagnosticCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  actions: {
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
});
