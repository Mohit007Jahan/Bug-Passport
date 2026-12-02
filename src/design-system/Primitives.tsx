import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { Radii, Spacing, Typography } from '../theme/tokens';

export type StatusTone = 'neutral' | 'accent' | 'success' | 'warning' | 'error' | 'metadata';

export function StatusBadge({
  label,
  tone = 'neutral',
  testID,
}: {
  label: string;
  tone?: StatusTone;
  testID?: string;
}) {
  const { colors } = useTheme();

  const palette = {
    neutral: { bg: colors.surfaceInset, fg: colors.textSecondary, border: colors.border },
    accent: { bg: colors.accentSubtle, fg: colors.accent, border: colors.accent },
    success: { bg: colors.successSubtle, fg: colors.success, border: colors.success },
    warning: { bg: colors.warningSubtle, fg: colors.warning, border: colors.warning },
    error: { bg: colors.errorSubtle, fg: colors.error, border: colors.error },
    metadata: { bg: colors.metadataSubtle, fg: colors.metadata, border: colors.metadata },
  }[tone];

  const IconComponent =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'error'
      ? XCircle
      : Info;

  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}>
      <IconComponent size={12} color={palette.fg} />
      <Text numberOfLines={1} style={[styles.badgeText, { color: palette.fg }]}>
        {label}
      </Text>
    </View>
  );
}

export function DiagnosticCard({
  children,
  style,
  accentTop = false,
  testID,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  accentTop?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderTopColor: accentTop ? colors.accent : colors.border,
          borderTopWidth: accentTop ? 2 : 1,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function MetricTile({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'error';
}) {
  const { colors } = useTheme();
  const valueColor =
    tone === 'accent'
      ? colors.accent
      : tone === 'success'
      ? colors.success
      : tone === 'warning'
      ? colors.warning
      : tone === 'error'
      ? colors.error
      : colors.textPrimary;

  return (
    <View
      style={[
        styles.metricTile,
        {
          backgroundColor: colors.surfaceInset,
          borderColor: colors.borderSubtle,
        },
      ]}>
      <Text numberOfLines={1} style={[Typography.metric, { color: valueColor }]}>
        {value}
      </Text>
      <Text numberOfLines={1} style={[Typography.caption, { color: colors.textMuted }]}>
        {label}
      </Text>
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderText}>
        <Text style={[Typography.label, { color: colors.textMuted }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[Typography.caption, { color: colors.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightSlot}
    </View>
  );
}

export function MetadataRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.metaRow, { borderBottomColor: colors.borderSubtle }]}>
      <Text style={[Typography.caption, { color: colors.textSecondary }]}>
        {label}
      </Text>
      <Text
        selectable
        numberOfLines={2}
        style={[
          mono ? Typography.monoSmall : Typography.body,
          styles.metaValue,
          { color: colors.textPrimary },
        ]}>
        {value}
      </Text>
    </View>
  );
}

export function WarningBanner({
  title,
  message,
  tone = 'warning',
}: {
  title: string;
  message: string;
  tone?: 'warning' | 'error' | 'accent';
}) {
  const { colors } = useTheme();
  const palette = {
    warning: { bg: colors.warningSubtle, border: colors.warning, fg: colors.warning },
    error: { bg: colors.errorSubtle, border: colors.error, fg: colors.error },
    accent: { bg: colors.accentSubtle, border: colors.accent, fg: colors.accent },
  }[tone];

  const IconComp = tone === 'error' ? XCircle : tone === 'warning' ? AlertTriangle : Info;

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}>
      <IconComp size={18} color={palette.fg} style={styles.bannerIcon} />
      <View style={styles.bannerBody}>
        <Text style={[Typography.h3, { color: palette.fg }]}>{title}</Text>
        <Text style={[Typography.caption, { color: colors.textPrimary }]}>
          {message}
        </Text>
      </View>
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();

  const styleByVariant = {
    primary: {
      bg: colors.accent,
      border: colors.accent,
      fg: colors.onAccent,
    },
    secondary: {
      bg: colors.surfaceElevated,
      border: colors.border,
      fg: colors.textPrimary,
    },
    danger: {
      bg: colors.error,
      border: colors.error,
      fg: colors.onAccent,
    },
    ghost: {
      bg: 'transparent',
      border: 'transparent',
      fg: colors.accent,
    },
  }[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: styleByVariant.bg,
          borderColor: styleByVariant.border,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
          transform: pressed && !disabled && !loading ? [{ scale: 0.985 }] : undefined,
        },
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={styleByVariant.fg} />
      ) : (
        <>
          {icon}
          <Text
            numberOfLines={2}
            style={[Typography.h3, styles.buttonLabel, { color: styleByVariant.fg }]}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function LoadingState({ message = 'Loading diagnostic data...' }: { message?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stateBox}>
      <ActivityIndicator size="large" color={colors.accent} />
      <Text style={[Typography.body, { color: colors.textSecondary }]}>
        {message}
      </Text>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <DiagnosticCard style={styles.stateBox}>
      <Text style={[Typography.h2, { color: colors.textPrimary }]}>{title}</Text>
      <Text
        style={[
          Typography.body,
          styles.centeredText,
          { color: colors.textSecondary },
        ]}>
        {message}
      </Text>
      {actionLabel && onAction ? (
        <ActionButton label={actionLabel} onPress={onAction} variant="secondary" />
      ) : null}
    </DiagnosticCard>
  );
}

export function ErrorState({
  title = 'Diagnostic Error',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <DiagnosticCard
      style={[styles.stateBox, { borderColor: colors.error }] as unknown as ViewStyle}>
      <XCircle size={24} color={colors.error} />
      <Text style={[Typography.h2, { color: colors.error }]}>{title}</Text>
      <Text
        style={[
          Typography.body,
          styles.centeredText,
          { color: colors.textSecondary },
        ]}>
        {message}
      </Text>
      {onRetry ? (
        <ActionButton label="Retry" onPress={onRetry} variant="secondary" />
      ) : null}
    </DiagnosticCard>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
    flexShrink: 1,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
    flexShrink: 1,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  sectionHeaderText: {
    flex: 1,
    gap: 2,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.md,
  },
  metaValue: {
    flex: 1,
    textAlign: 'right',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.sm,
    gap: Spacing.sm,
  },
  bannerIcon: {
    marginTop: 2,
  },
  bannerBody: {
    flex: 1,
    gap: 3,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  metricTile: {
    flex: 1,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    gap: 2,
  },
  buttonLabel: {
    flexShrink: 1,
    textAlign: 'center',
  },
  stateBox: {
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  centeredText: {
    textAlign: 'center',
  },
});
