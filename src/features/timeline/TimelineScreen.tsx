import React, { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { FilterChipRow } from '../../components/FilterBar';
import { TimelineItem } from '../../components/TimelineItem';
import {
  ActionButton,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { TimelineEvent, TimelineSeverity } from '../../types/diagnostics';
import { Radii, Spacing, Typography } from '../../theme/tokens';
import { formatTimestamp } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'Timeline'>;

const SEVERITY_OPTIONS: { value: TimelineSeverity; label: string }[] = [
  { value: 'INFO', label: 'Info' },
  { value: 'WARNING', label: 'Warning' },
  { value: 'ERROR', label: 'Error' },
  { value: 'CRITICAL', label: 'Critical' },
];

export function TimelineScreen({ navigation, route }: Props) {
  const { sessionId } = route.params;
  const { colors } = useTheme();
  const { repository } = useDiagnostics();

  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [severities, setSeverities] = useState<TimelineSeverity[]>([
    'INFO',
    'WARNING',
    'ERROR',
    'CRITICAL',
  ]);
  const [selectedEvent, setSelectedEvent] = useState<TimelineEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const list = await repository.getTimelineForSession(sessionId);
      setEvents(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load timeline.');
    } finally {
      setLoading(false);
    }
  }, [repository, sessionId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(
    () => events.filter(e => severities.includes(e.severity)),
    [events, severities],
  );

  const toggleSeverity = (s: TimelineSeverity) => {
    setSeverities(prev =>
      prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s],
    );
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Building chronological timeline..." />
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
      <FilterChipRow
        options={SEVERITY_OPTIONS}
        selected={severities}
        onToggle={toggleSeverity}
      />

      {filtered.length === 0 ? (
        <EmptyState
          title="No Timeline Events"
          message="No events match your current severity filter."
          actionLabel="Add Note"
          onAction={() => navigation.navigate('AnnotationEditor', { sessionId })}
        />
      ) : (
        filtered.map((event, idx) => (
          <TimelineItem
            key={event.id}
            event={event}
            isLast={idx === filtered.length - 1}
            onPress={setSelectedEvent}
          />
        ))
      )}

      <Modal
        visible={selectedEvent !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedEvent(null)}>
        <Pressable
          style={styles.backdrop}
          onPress={() => setSelectedEvent(null)}>
          {selectedEvent ? (
            <Pressable
              onPress={() => {}}
              style={[
                styles.sheet,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.label, { color: colors.accent }]}>
                {selectedEvent.category.replace(/_/g, ' ')}
              </Text>
              <Text style={[Typography.h2, { color: colors.textPrimary }]}>
                {selectedEvent.title}
              </Text>
              <Text style={[Typography.body, { color: colors.textSecondary }]}>
                {selectedEvent.description}
              </Text>
              <MetadataRow
                label="Timestamp"
                value={formatTimestamp(selectedEvent.timestampMs)}
                mono
              />
              <MetadataRow label="Severity" value={selectedEvent.severity} />
              {selectedEvent.evidenceRefId ? (
                <ActionButton
                  label="Inspect Linked Crash Evidence"
                  onPress={() => {
                    const refId = selectedEvent.evidenceRefId!;
                    setSelectedEvent(null);
                    navigation.navigate('CrashDetails', {
                      crashId: refId,
                      sessionId,
                    });
                  }}
                />
              ) : null}
              <ActionButton
                label="Annotate This Event"
                variant="secondary"
                onPress={() => {
                  const evId = selectedEvent.id;
                  setSelectedEvent(null);
                  navigation.navigate('AnnotationEditor', {
                    sessionId,
                    linkedEventId: evId,
                  });
                }}
              />
              <ActionButton
                label="Close"
                variant="ghost"
                onPress={() => setSelectedEvent(null)}
              />
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
    padding: Spacing.md,
  },
  sheet: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
});
