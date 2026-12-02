import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight, Info, Lock, Shield, Sliders } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { DiagnosticCard, SectionHeader } from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { Spacing, Typography } from '../../theme/tokens';

function SettingsLinkRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.row, { borderBottomColor: colors.borderSubtle }]}>
      {icon}
      <View style={styles.rowText}>
        <Text style={[Typography.h3, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[Typography.caption, { color: colors.textSecondary }]}>
          {subtitle}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export function SettingsScreen() {
  const { mode, colors, toggleMode } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <ScreenContainer safeBottom={false}>
      <SectionHeader title="Appearance" />
      <DiagnosticCard>
        <View style={styles.themeRow}>
          <View style={styles.rowText}>
            <Text style={[Typography.h3, { color: colors.textPrimary }]}>
              Dark Studio Theme
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {mode === 'dark'
                ? 'Active: Deep Charcoal Studio (Primary)'
                : 'Active: High-Contrast Light'}
            </Text>
          </View>
          <Switch
            value={mode === 'dark'}
            onValueChange={toggleMode}
            trackColor={{ false: colors.border, true: colors.accent }}
          />
        </View>
      </DiagnosticCard>

      <SectionHeader title="Diagnostics & Privacy" />
      <DiagnosticCard>
        <SettingsLinkRow
          icon={<Shield size={18} color={colors.accent} />}
          title="Shizuku Setup & Authorization"
          subtitle="Check binder status, privilege UID, and onboarding guide"
          onPress={() => navigation.navigate('ShizukuSetup')}
        />
        <SettingsLinkRow
          icon={<Sliders size={18} color={colors.metadata} />}
          title="Capability Center"
          subtitle="Inspect live Android diagnostic capabilities and restrictions"
          onPress={() => navigation.navigate('CapabilityCenter')}
        />
        <SettingsLinkRow
          icon={<Lock size={18} color={colors.success} />}
          title="Privacy & Data Retention"
          subtitle="Auto-retention window, log persistence, and wipe controls"
          onPress={() => navigation.navigate('PrivacyControls')}
        />
        <SettingsLinkRow
          icon={<Info size={18} color={colors.textSecondary} />}
          title="About & Self-Diagnostics"
          subtitle="Local-first verification, version info, and internal health check"
          onPress={() => navigation.navigate('AboutDiagnostics')}
        />
      </DiagnosticCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  themeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
