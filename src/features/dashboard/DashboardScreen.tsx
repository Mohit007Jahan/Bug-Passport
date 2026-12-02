import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Cpu, Play, Shield, Terminal } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import {
  ActionButton,
  DiagnosticCard,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  MetricTile,
  SectionHeader,
  StatusBadge,
  StatusTone,
  WarningBanner,
} from '../../design-system/Primitives';
import { BugPassportLogo } from '../../components/BugPassportLogo';
import { SessionCard } from '../../components/SessionCard';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import {
  CrashEvidence,
  DeviceInfo,
  DiagnosticCapability,
  InvestigationSession,
  ShizukuStatus,
} from '../../types/diagnostics';
import { Spacing, Typography } from '../../theme/tokens';
import { formatBytes } from '../../utils/format';

export function DashboardScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isFocused = useIsFocused();
  const { repository, setActiveSessionId } = useDiagnostics();

  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [shizuku, setShizuku] = useState<ShizukuStatus | null>(null);
  const [capabilities, setCapabilities] = useState<DiagnosticCapability[]>([]);
  const [sessions, setSessions] = useState<InvestigationSession[]>([]);
  const [crashes, setCrashes] = useState<CrashEvidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;
  const lastShizukuStateRef = useRef<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      setError(null);
      const [dev, shiz, caps, sessList, crashList] = await Promise.all([
        repository.getDeviceInfo(),
        repository.getShizukuStatus(),
        repository.getCapabilityMatrix(),
        repository.getSessions(),
        repository.getCrashesForSession(null),
      ]);
      lastShizukuStateRef.current = shiz.connectionState;
      setDevice(dev);
      setShizuku(shiz);
      setCapabilities(caps);
      setSessions(sessList);
      setCrashes(crashList);
      const active = sessList.find(s => s.status === 'ACTIVE');
      setActiveSessionId(active ? active.id : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [repository, setActiveSessionId]);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard]),
  );

  useEffect(() => {
    const unsubShizuku = repository.subscribeToShizukuChanges(next => {
      const prevState = lastShizukuStateRef.current;
      lastShizukuStateRef.current = next.connectionState;
      setShizuku(next);
      if (isFocusedRef.current && prevState !== next.connectionState) {
        repository.getCapabilityMatrix().then(setCapabilities).catch(() => {});
      }
    });
    const unsubSession = repository.subscribeToSessionChanges(updated => {
      setActiveSessionId(updated.status === 'ACTIVE' ? updated.id : null);
      if (!isFocusedRef.current) return;
      setSessions(prev => {
        const exists = prev.some(s => s.id === updated.id);
        const nextList = exists
          ? prev.map(s => (s.id === updated.id ? updated : s))
          : [updated, ...prev];
        return nextList;
      });
      if (updated.crashCount > 0) {
        repository.getCrashesForSession(null).then(setCrashes).catch(() => {});
      }
    });
    return () => {
      unsubShizuku();
      unsubSession();
    };
  }, [repository, setActiveSessionId]);

  if (loading) {
    return (
      <ScreenContainer safeBottom={false}>
        <LoadingState message="Collecting device and capability telemetry..." />
      </ScreenContainer>
    );
  }

  if (error || !device || !shizuku) {
    return (
      <ScreenContainer safeBottom={false}>
        <ErrorState message={error ?? 'Dashboard telemetry unavailable.'} onRetry={loadDashboard} />
      </ScreenContainer>
    );
  }

  const activeSession = sessions.find(s => s.status === 'ACTIVE') ?? null;
  const availableCount = capabilities.filter(c => c.availability === 'AVAILABLE').length;
  const shizukuTone: StatusTone =
    shizuku.connectionState === 'AUTHORIZED'
      ? 'success'
      : shizuku.connectionState === 'NOT_INSTALLED'
      ? 'error'
      : 'warning';

  return (
    <ScreenContainer safeBottom={false}>
      {repository.isSampleMode ? (
        <WarningBanner
          tone="accent"
          title="UI Foundation Preview Mode"
          message="Showing isolated Phase 2 sample data. Native Shizuku, Room, and live logcat bind in Phases 3–9."
        />
      ) : null}

      <DiagnosticCard accentTop>
        <View style={styles.rowBetween}>
          <View style={styles.heroBrandRow}>
            <BugPassportLogo size={38} />
            <View style={styles.heroBrandText}>
              <StatusBadge
                label={activeSession ? 'COLLECTION ACTIVE' : 'IDLE · NO COLLECTION'}
                tone={activeSession ? 'accent' : 'neutral'}
              />
            </View>
          </View>
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            API {device.apiLevel}
          </Text>
        </View>
        <Text style={[Typography.h1, { color: colors.textPrimary }]}>
          {activeSession ? activeSession.title : 'Diagnostic Studio Ready'}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          {activeSession
            ? `Collecting from ${activeSession.selectedSources.length} diagnostic source(s).`
            : 'Start an investigation to capture consent-gated device logs, crash evidence, and timeline notes.'}
        </Text>
        <View style={styles.kpiRow}>
          <MetricTile
            label="Capabilities"
            value={`${availableCount}/${capabilities.length}`}
            tone={availableCount === capabilities.length ? 'success' : 'accent'}
          />
          <MetricTile
            label="Sessions"
            value={String(sessions.length)}
            tone="neutral"
          />
          <MetricTile
            label="Crashes"
            value={String(crashes.length)}
            tone={crashes.length > 0 ? 'error' : 'neutral'}
          />
        </View>
        {activeSession ? (
          <ActionButton
            label="Open Active Investigation"
            icon={<Terminal size={16} color={colors.onAccent} />}
            onPress={() =>
              navigation.navigate('ActiveInvestigation', {
                sessionId: activeSession.id,
              })
            }
          />
        ) : (
          <ActionButton
            label="Start Investigation"
            icon={<Play size={16} color={colors.onAccent} />}
            onPress={() => navigation.navigate('StartInvestigation')}
          />
        )}
      </DiagnosticCard>

      <SectionHeader title="Shizuku & Capabilities" />
      <DiagnosticCard>
        <View style={styles.rowBetween}>
          <View style={styles.iconTitle}>
            <Shield size={18} color={colors.accent} />
            <Text style={[Typography.h3, { color: colors.textPrimary }]}>
              Shizuku Connection
            </Text>
          </View>
          <StatusBadge
            label={shizuku.connectionState.replace(/_/g, ' ')}
            tone={shizukuTone}
          />
        </View>
        <MetadataRow
          label="Privilege Level"
          value={
            shizuku.privilegeLevel === 'ROOT'
              ? 'Root (UID 0)'
              : shizuku.privilegeLevel === 'ADB_SHELL'
              ? 'ADB Shell (UID 2000)'
              : 'Unavailable (Sandbox)'
          }
        />
        <MetadataRow
          label="Available Capabilities"
          value={`${availableCount} of ${capabilities.length} active`}
        />
        <View style={styles.inlineButtons}>
          <View style={styles.flexOne}>
            <ActionButton
              label="Shizuku Setup"
              variant="secondary"
              onPress={() => navigation.navigate('ShizukuSetup')}
            />
          </View>
          <View style={styles.flexOne}>
            <ActionButton
              label="Capability Matrix"
              variant="secondary"
              onPress={() => navigation.navigate('CapabilityCenter')}
            />
          </View>
        </View>
      </DiagnosticCard>

      <SectionHeader title="Device Telemetry" />
      <DiagnosticCard>
        <View style={styles.iconTitle}>
          <Cpu size={18} color={colors.metadata} />
          <Text style={[Typography.h3, { color: colors.textPrimary }]}>
            {device.manufacturer} {device.model}
          </Text>
        </View>
        <MetadataRow label="Android Version" value={`${device.androidVersion} (API ${device.apiLevel})`} />
        <MetadataRow label="Build ID" value={device.buildId} mono />
        <MetadataRow
          label="Memory Available"
          value={`${formatBytes(device.availableRamBytes)} / ${formatBytes(device.totalRamBytes)}`}
        />
        <MetadataRow
          label="Storage Available"
          value={`${formatBytes(device.availableStorageBytes)} / ${formatBytes(device.totalStorageBytes)}`}
        />
      </DiagnosticCard>

      <SectionHeader
        title="Recent Crash Investigations"
        subtitle={`${crashes.length} recorded`}
      />
      {crashes.length === 0 ? (
        <EmptyState
          title="No Crash Evidence"
          message="No crashes or ANRs have been detected in local investigations yet."
        />
      ) : (
        crashes.slice(0, 3).map(crash => (
          <Pressable
            key={crash.id}
            onPress={() =>
              navigation.navigate('CrashDetails', {
                crashId: crash.id,
                sessionId: crash.sessionId,
              })
            }>
            <DiagnosticCard>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={crash.confidence}
                  tone={crash.confidence === 'CONFIRMED' ? 'error' : 'warning'}
                />
                <Text style={[Typography.monoSmall, { color: colors.metadata }]}>
                  {crash.category}
                </Text>
              </View>
              <Text
                numberOfLines={2}
                style={[Typography.h3, { color: colors.textPrimary }]}>
                {crash.title}
              </Text>
              <Text style={[Typography.monoSmall, { color: colors.textSecondary }]}>
                {crash.packageName ?? 'Unknown process'}
              </Text>
            </DiagnosticCard>
          </Pressable>
        ))
      )}

      <SectionHeader
        title="Recent Investigations"
        subtitle={`${sessions.length} stored locally`}
      />
      {sessions.length === 0 ? (
        <EmptyState
          title="No Investigations Yet"
          message="Start your first diagnostic investigation to capture device state and logs."
          actionLabel="Start Investigation"
          onAction={() => navigation.navigate('StartInvestigation')}
        />
      ) : (
        sessions.slice(0, 3).map(session => (
          <SessionCard
            key={session.id}
            session={session}
            onPress={() =>
              navigation.navigate(
                session.status === 'ACTIVE'
                  ? 'ActiveInvestigation'
                  : 'InvestigationDetails',
                { sessionId: session.id },
              )
            }
          />
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  heroBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  heroBrandText: {
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  iconTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  inlineButtons: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  flexOne: {
    flex: 1,
  },
});
