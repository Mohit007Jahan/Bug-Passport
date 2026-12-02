import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FileText, MessageSquarePlus, Terminal, Trash2 } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { ConfirmationModal } from '../../components/ConfirmationModal';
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
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import {
  CrashEvidence,
  InvestigationSession,
  TimelineEvent,
  UserAnnotation,
} from '../../types/diagnostics';
import { Spacing, Typography } from '../../theme/tokens';
import { formatDuration, formatTimestamp } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'InvestigationDetails'>;

export function InvestigationDetailsScreen({ navigation, route }: Props) {
  const { sessionId } = route.params;
  const { colors } = useTheme();
  const { repository } = useDiagnostics();

  const [session, setSession] = useState<InvestigationSession | null>(null);
  const [crashes, setCrashes] = useState<CrashEvidence[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [annotations, setAnnotations] = useState<UserAnnotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [sess, crashList, tl, ann] = await Promise.all([
        repository.getSessionById(sessionId),
        repository.getCrashesForSession(sessionId),
        repository.getTimelineForSession(sessionId),
        repository.getAnnotationsForSession(sessionId),
      ]);
      setSession(sess);
      setCrashes(crashList);
      setTimeline(tl);
      setAnnotations(ann);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load details.');
    } finally {
      setLoading(false);
    }
  }, [repository, sessionId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleDelete = async () => {
    setConfirmDelete(false);
    try {
      await repository.deleteInvestigation(sessionId);
      navigation.goBack();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to delete investigation.');
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading investigation record..." />
      </ScreenContainer>
    );
  }

  if (error || !session) {
    return (
      <ScreenContainer>
        <ErrorState message={error ?? 'Investigation not found.'} onRetry={load} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <DiagnosticCard accentTop>
        <View style={styles.rowBetween}>
          <StatusBadge
            label={session.status}
            tone={session.status === 'COMPLETED' ? 'success' : 'warning'}
          />
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            {session.id}
          </Text>
        </View>
        <Text style={[Typography.h1, { color: colors.textPrimary }]}>
          {session.title}
        </Text>
        <Text style={[Typography.body, { color: colors.textSecondary }]}>
          {session.problemDescription || 'No problem description recorded.'}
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
        <MetadataRow label="Started" value={formatTimestamp(session.startedAtMs)} mono />
        <MetadataRow
          label="Duration"
          value={formatDuration(session.startedAtMs, session.endedAtMs)}
        />
        <MetadataRow
          label="Target Package"
          value={session.targetPackageName ?? 'System-wide'}
          mono
        />
        <MetadataRow
          label="Shizuku at Start"
          value={`${session.shizukuStateAtStart} (${session.privilegeAtStart})`}
        />
      </DiagnosticCard>

      {session.collectionWarnings.length > 0 ? (
        <WarningBanner
          tone="warning"
          title="Evidence Limitations & Warnings"
          message={session.collectionWarnings.join('\n')}
        />
      ) : null}

      <ActionButton
        label="Generate & Preview Bug Report"
        icon={<FileText size={16} color={colors.onAccent} />}
        onPress={() => navigation.navigate('ReportPreview', { sessionId })}
      />
      <ActionButton
        label={`View Captured Logs (${session.logCount})`}
        variant="secondary"
        icon={<Terminal size={16} color={colors.textPrimary} />}
        onPress={() =>
          navigation.navigate('MainTabs', {
            screen: 'LiveLogsTab',
            params: { sessionId },
          })
        }
      />

      <SectionHeader
        title="Crash Evidence"
        subtitle={`${crashes.length} item(s)`}
      />
      {crashes.length === 0 ? (
        <EmptyState
          title="No Crashes Detected"
          message="No fatal exceptions, native crashes, or ANRs were observed during this session."
        />
      ) : (
        crashes.map(crash => (
          <Pressable
            key={crash.id}
            onPress={() =>
              navigation.navigate('CrashDetails', {
                crashId: crash.id,
                sessionId,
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
              <Text style={[Typography.h3, { color: colors.textPrimary }]}>
                {crash.title}
              </Text>
            </DiagnosticCard>
          </Pressable>
        ))
      )}

      <SectionHeader
        title="Timeline & Annotations"
        subtitle={`${timeline.length} event(s) · ${annotations.length} note(s)`}
      />
      <View style={styles.rowActions}>
        <View style={styles.flexOne}>
          <ActionButton
            label="Full Timeline"
            variant="secondary"
            onPress={() => navigation.navigate('Timeline', { sessionId })}
          />
        </View>
        <View style={styles.flexOne}>
          <ActionButton
            label="Add Note"
            variant="secondary"
            icon={<MessageSquarePlus size={16} color={colors.textPrimary} />}
            onPress={() => navigation.navigate('AnnotationEditor', { sessionId })}
          />
        </View>
      </View>

      {annotations.map(ann => (
        <Pressable
          key={ann.id}
          onPress={() =>
            navigation.navigate('AnnotationEditor', {
              sessionId,
              annotationId: ann.id,
            })
          }>
          <DiagnosticCard>
            <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
              {formatTimestamp(ann.timestampMs)}
            </Text>
            <Text style={[Typography.body, { color: colors.textPrimary }]}>
              {ann.note}
            </Text>
            {ann.screenshotLabel ? (
              <Text style={[Typography.caption, { color: colors.accent }]}>
                Attachment: {ann.screenshotLabel}
              </Text>
            ) : null}
          </DiagnosticCard>
        </Pressable>
      ))}

      <ActionButton
        label="Delete Investigation"
        variant="danger"
        icon={<Trash2 size={16} color={colors.onAccent} />}
        onPress={() => setConfirmDelete(true)}
      />

      <ConfirmationModal
        visible={confirmDelete}
        title="Delete Investigation?"
        message="This permanently removes this investigation, its timeline events, crash evidence, and annotations from local storage."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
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
  kpiRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  rowActions: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  flexOne: {
    flex: 1,
  },
});
