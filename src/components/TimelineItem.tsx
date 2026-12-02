import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle,
  FileOutput,
  MessageSquarePlus,
  Play,
  Square,
  Unplug,
} from 'lucide-react-native';
import { TimelineEvent } from '../types/diagnostics';
import { useTheme } from '../theme/ThemeContext';
import { Radii, Spacing, Typography } from '../theme/tokens';
import { formatTimestamp } from '../utils/format';

export function TimelineItem({
  event,
  isLast,
  onPress,
}: {
  event: TimelineEvent;
  isLast: boolean;
  onPress: (event: TimelineEvent) => void;
}) {
  const { colors } = useTheme();

  const accentColor = {
    INFO: colors.accent,
    WARNING: colors.warning,
    ERROR: colors.error,
    CRITICAL: colors.error,
  }[event.severity];

  const IconComp =
    event.category === 'SESSION_STARTED'
      ? Play
      : event.category === 'SESSION_STOPPED'
      ? Square
      : event.category === 'CRASH_DETECTED'
      ? AlertOctagon
      : event.category === 'SHIZUKU_DISCONNECTED'
      ? Unplug
      : event.category === 'ANNOTATION_ADDED'
      ? MessageSquarePlus
      : event.category === 'EXPORT_CREATED'
      ? FileOutput
      : event.severity === 'WARNING' || event.severity === 'ERROR'
      ? AlertTriangle
      : CheckCircle;

  return (
    <Pressable onPress={() => onPress(event)} style={styles.container}>
      <View style={styles.rail}>
        <View
          style={[
            styles.node,
            { backgroundColor: colors.surface, borderColor: accentColor },
          ]}>
          <IconComp size={13} color={accentColor} />
        </View>
        {!isLast ? (
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        ) : null}
      </View>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}>
        <View style={styles.header}>
          <Text style={[Typography.label, { color: accentColor }]}>
            {event.category.replace(/_/g, ' ')}
          </Text>
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            {formatTimestamp(event.timestampMs).split(' ')[1]}
          </Text>
        </View>
        <Text style={[Typography.h3, { color: colors.textPrimary }]}>
          {event.title}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          {event.description}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  rail: {
    width: 28,
    alignItems: 'center',
  },
  node: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: {
    width: 2,
    flex: 1,
    marginVertical: 2,
  },
  card: {
    flex: 1,
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
    gap: 4,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
