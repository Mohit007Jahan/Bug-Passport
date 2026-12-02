import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { InvestigationSession } from '../types/diagnostics';
import { useTheme } from '../theme/ThemeContext';
import {
  DiagnosticCard,
  StatusBadge,
  StatusTone,
} from '../design-system/Primitives';
import { Spacing, Typography } from '../theme/tokens';
import { formatTimestamp } from '../utils/format';

export function SessionCard({
  session,
  onPress,
}: {
  session: InvestigationSession;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  const statusTone: StatusTone =
    session.status === 'ACTIVE'
      ? 'accent'
      : session.status === 'COMPLETED'
      ? 'success'
      : session.status === 'ERROR'
      ? 'error'
      : 'warning';

  return (
    <Pressable onPress={onPress}>
      <DiagnosticCard>
        <View style={styles.header}>
          <StatusBadge label={session.status} tone={statusTone} />
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            {session.id}
          </Text>
        </View>
        <View style={styles.titleRow}>
          <Text
            numberOfLines={1}
            style={[Typography.h2, styles.title, { color: colors.textPrimary }]}>
            {session.title}
          </Text>
          <ChevronRight size={18} color={colors.textMuted} />
        </View>
        {session.targetPackageName ? (
          <Text
            numberOfLines={1}
            style={[Typography.monoSmall, { color: colors.metadata }]}>
            Target: {session.targetPackageName}
          </Text>
        ) : null}
        <Text
          numberOfLines={2}
          style={[Typography.caption, { color: colors.textSecondary }]}>
          {session.problemDescription || 'No problem description provided.'}
        </Text>
        <View style={[styles.footer, { borderTopColor: colors.borderSubtle }]}>
          <Text style={[Typography.caption, { color: colors.textMuted }]}>
            {formatTimestamp(session.startedAtMs)}
          </Text>
          <Text style={[Typography.monoSmall, { color: colors.textSecondary }]}>
            {session.logCount} logs · {session.errorCount} err · {session.crashCount} crash
          </Text>
        </View>
      </DiagnosticCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  title: {
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
