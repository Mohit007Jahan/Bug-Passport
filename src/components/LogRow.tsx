import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CheckSquare, Square } from 'lucide-react-native';
import { LogEntry, LogPriority } from '../types/diagnostics';
import { useTheme } from '../theme/ThemeContext';
import { Radii, Spacing, Typography } from '../theme/tokens';

const PRIORITY_LABEL: Record<LogPriority, string> = {
  V: 'V',
  D: 'D',
  I: 'I',
  W: 'W',
  E: 'E',
  F: 'F',
};

export const LogRow = React.memo(function LogRow({
  entry,
  selected,
  selectionMode,
  onPress,
  onLongPress,
}: {
  entry: LogEntry;
  selected: boolean;
  selectionMode: boolean;
  onPress: (entry: LogEntry) => void;
  onLongPress: (entry: LogEntry) => void;
}) {
  const { colors } = useTheme();

  const priorityColor = {
    V: colors.logVerbose,
    D: colors.logDebug,
    I: colors.logInfo,
    W: colors.logWarn,
    E: colors.logError,
    F: colors.logFatal,
  }[entry.priority];

  return (
    <Pressable
      onPress={() => onPress(entry)}
      onLongPress={() => onLongPress(entry)}
      style={[
        styles.row,
        {
          backgroundColor: selected ? colors.accentSubtle : colors.surface,
          borderBottomColor: colors.borderSubtle,
        },
      ]}>
      {selectionMode ? (
        <View style={styles.checkbox}>
          {selected ? (
            <CheckSquare size={16} color={colors.accent} />
          ) : (
            <Square size={16} color={colors.textMuted} />
          )}
        </View>
      ) : null}
      <View
        style={[
          styles.priorityPill,
          { borderColor: priorityColor, backgroundColor: colors.surfaceInset },
        ]}>
        <Text style={[Typography.monoSmall, { color: priorityColor, fontWeight: '700' }]}>
          {PRIORITY_LABEL[entry.priority]}
        </Text>
      </View>
      <View style={styles.content}>
        <View style={styles.metaLine}>
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            {entry.formattedTime}
          </Text>
          <Text
            numberOfLines={1}
            style={[Typography.monoSmall, styles.tag, { color: colors.metadata }]}>
            {entry.tag}
          </Text>
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            {entry.pid}/{entry.tid}
          </Text>
        </View>
        <Text
          numberOfLines={6}
          style={[Typography.mono, { color: colors.textPrimary }]}>
          {entry.message}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.xs,
  },
  checkbox: {
    paddingTop: 2,
  },
  priorityPill: {
    width: 22,
    height: 22,
    borderRadius: Radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  content: {
    flex: 1,
    gap: 2,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  tag: {
    flex: 1,
    fontWeight: '600',
  },
});
