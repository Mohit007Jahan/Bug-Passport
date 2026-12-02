import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Clock, MessageSquarePlus, Square, Terminal } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import {
  ActionButton,
  DiagnosticCard,
  ErrorState,
  LoadingState,
  MetadataRow,
  MetricTile,
  StatusBadge,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { InvestigationSession } from '../../types/diagnostics';
import { Spacing, Typography } from '../../theme/tokens';
import { formatDuration } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'ActiveInvestigation'>;

export function ActiveInvestigationScreen({ navigation, route }: Props) {
  const { sessionId } = route.params;
  const { colors } = useTheme();
  const { repository, setActiveSessionId } = useDiagnostics();

  const [session, setSession] = useState<InvestigationSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [stopping, setStopping] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const found = await repository.getSessionById(sessionId);
      setSession(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load session.');
    } finally {
      setLoading(false);
    }
  }, [repository, sessionId]);

  useEffect(() => {
    load();
    const unsub = repository.subscribeToSessionChanges(updated => {
      if (updated.id === sessionId) {
        setSession(updated);
      }
    });
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [load, repository, sessionId]);

  const handleStop = async () => {
    setConfirmStop(false);
    setStopping(true);
    try {
      const finalized = await repository.stopInvestigation(sessionId);
      setSession(finalized);
      setActiveSessionId(null);
      navigation.replace('InvestigationDetails', { sessionId });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop session.');
      setStopping(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Restoring active investigation state..." />
      </ScreenContainer>
    );
  }

  if (error || !session) {
    return (
      <ScreenContainer>
        <ErrorState message={error ?? 'Investigation session not found.'} onRetry={load} />
      </ScreenContainer>
    );
  }

  const durationText = formatDuration(
    session.startedAtMs,
    session.endedAtMs ?? Date.now() + tick * 0,
  );

  return (
    <ScreenContainer>
      <DiagnosticCard accentTop>
        <View style={styles.rowBetween}>
          <StatusBadge
            label={session.status === 'ACTIVE' ? 'COLLECTING' : session.status}
            tone={session.status === 'ACTIVE' ? 'accent' : 'success'}
          />
          <Text style={[Typography.mono, { color: colors.textPrimary }]}>
            {durationText}
          </Text>
        </View>
        <Text style={[Typography.h1, { color: colors.textPrimary }]}>
          {session.title}
        </Text>
        <View style={styles.kpiRow}>
          <MetricTile label="Logs" value={String(session.logCount)} tone="accent" />
          <MetricTile
            label="Errors"
            value={String(session.errorCount)}
            tone={session.errorCount > 0 ? 'warning' : 'neutral'}
          />
          <MetricTile
            label="Crashes"
            value={String(session.crashCount)}
            tone={session.crashCount > 0 ? 'error' : 'neutral'}
          />
        </View>
        <MetadataRow label="Session ID" value={session.id} mono />
        <MetadataRow
          label="Target Package"
          value={session.targetPackageName ?? 'System-wide'}
          mono
        />
        <MetadataRow
          label="Shizuku State"
          value={`${session.shizukuStateAtStart} (${session.privilegeAtStart})`}
        />
      </DiagnosticCard>

      {session.collectionWarnings.length > 0 ? (
        <WarningBanner
          tone="warning"
          title="Collection Warnings"
          message={session.collectionWarnings.join('\n')}
        />
      ) : null}

      <View style={styles.actions}>
        <ActionButton
          label="Open Live Log Stream"
          variant="secondary"
          icon={<Terminal size={16} color={colors.textPrimary} />}
          onPress={() =>
            navigation.navigate('MainTabs', {
              screen: 'LiveLogsTab',
              params: { sessionId: session.id },
            })
          }
        />
        <ActionButton
          label="Add Timestamped Note / Screenshot"
          variant="secondary"
          icon={<MessageSquarePlus size={16} color={colors.textPrimary} />}
          onPress={() =>
            navigation.navigate('AnnotationEditor', { sessionId: session.id })
          }
        />
        <ActionButton
          label="View Diagnostic Timeline"
          variant="secondary"
          icon={<Clock size={16} color={colors.textPrimary} />}
          onPress={() =>
            navigation.navigate('Timeline', { sessionId: session.id })
          }
        />
        {session.status === 'ACTIVE' ? (
          <ActionButton
            label="Stop & Finalize Investigation"
            variant="danger"
            loading={stopping}
            icon={<Square size={16} color={colors.onAccent} />}
            onPress={() => setConfirmStop(true)}
          />
        ) : (
          <ActionButton
            label="Open Investigation Summary"
            onPress={() =>
              navigation.replace('InvestigationDetails', { sessionId })
            }
          />
        )}
      </View>

      <ConfirmationModal
        visible={confirmStop}
        title="Stop Investigation?"
        message="This stops log collection, shuts down the foreground service, and finalizes the session summary."
        confirmLabel="Stop & Finalize"
        destructive
        onConfirm={handleStop}
        onCancel={() => setConfirmStop(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  actions: {
    gap: Spacing.sm,
  },
});
