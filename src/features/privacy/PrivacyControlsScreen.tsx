import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { ScreenContainer } from '../../components/ScreenContainer';
import { ConfirmationModal } from '../../components/ConfirmationModal';
import {
  ActionButton,
  DiagnosticCard,
  ErrorState,
  LoadingState,
  SectionHeader,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { RetentionSettings } from '../../types/diagnostics';
import { Radii, Spacing, Typography } from '../../theme/tokens';

const RETENTION_OPTIONS: { label: string; days: number | null }[] = [
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: 'Manual Only (No Auto-Purge)', days: null },
];

export function PrivacyControlsScreen() {
  const { colors } = useTheme();
  const { repository, setActiveSessionId } = useDiagnostics();

  const [settings, setSettings] = useState<RetentionSettings | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const s = await repository.getRetentionSettings();
      setSettings(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load privacy settings.');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    load();
  }, [load]);

  const updateSettings = async (next: RetentionSettings) => {
    const prev = settings;
    setSettings(next);
    setError(null);
    try {
      await repository.saveRetentionSettings(next);
      setStatusMessage('Retention preferences saved locally.');
    } catch (e) {
      setSettings(prev);
      setError(e instanceof Error ? e.message : 'Unable to save retention settings.');
    }
  };

  const handleClearLogs = async () => {
    try {
      await repository.clearVisibleLogs(null);
      setStatusMessage('Cleared buffered logs from local session memory.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to clear logs.');
    }
  };

  const handleWipeAll = async () => {
    setConfirmWipe(false);
    try {
      await repository.deleteAllInvestigations();
      setActiveSessionId(null);
      setStatusMessage('All investigations, events, annotations, and logs deleted.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to erase investigations.');
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading local privacy controls..." />
      </ScreenContainer>
    );
  }

  if (!settings) {
    return (
      <ScreenContainer>
        <ErrorState message={error ?? 'Privacy controls unavailable.'} onRetry={load} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <WarningBanner
        tone="accent"
        title="Local-First Encryption & Storage"
        message="No diagnostic data leaves your device automatically. Sensitive stored payloads are encrypted with Android Keystore AES-GCM."
      />

      {error ? (
        <WarningBanner tone="error" title="Action Failed" message={error} />
      ) : null}

      {statusMessage ? (
        <WarningBanner tone="accent" title="Updated" message={statusMessage} />
      ) : null}

      <SectionHeader title="Session Retention Policy" />
      <DiagnosticCard>
        {RETENTION_OPTIONS.map(opt => {
          const active = settings.autoRetentionDays === opt.days;
          return (
            <Pressable
              key={String(opt.days)}
              onPress={() =>
                updateSettings({ ...settings, autoRetentionDays: opt.days })
              }
              style={[
                styles.optionRow,
                {
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active
                    ? colors.accentSubtle
                    : colors.surfaceInset,
                },
              ]}>
              <Text style={[Typography.h3, { color: colors.textPrimary }]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}

        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={[Typography.body, { color: colors.textPrimary }]}>
              Persist bounded log excerpts locally
            </Text>
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              Disable to keep only session metadata & crash summaries after stop.
            </Text>
          </View>
          <Switch
            value={settings.persistBoundedLogs}
            onValueChange={v =>
              updateSettings({ ...settings, persistBoundedLogs: v })
            }
            trackColor={{ false: colors.border, true: colors.accent }}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={[Typography.body, { color: colors.textPrimary }]}>
              Retain exported report copies in app cache
            </Text>
          </View>
          <Switch
            value={settings.keepExportCopies}
            onValueChange={v =>
              updateSettings({ ...settings, keepExportCopies: v })
            }
            trackColor={{ false: colors.border, true: colors.accent }}
          />
        </View>
      </DiagnosticCard>

      <SectionHeader title="Local Data Deletion" />
      <View style={styles.actions}>
        <ActionButton
          label="Clear Collected Log Buffer"
          variant="secondary"
          onPress={handleClearLogs}
        />
        <ActionButton
          label="Delete All Investigations"
          variant="danger"
          icon={<Trash2 size={16} color={colors.onAccent} />}
          onPress={() => setConfirmWipe(true)}
        />
      </View>

      <ConfirmationModal
        visible={confirmWipe}
        title="Delete All Investigations?"
        message="This permanently erases every stored investigation, timeline, crash evidence record, and note from this device."
        confirmLabel="Erase All Local Data"
        destructive
        onConfirm={handleWipeAll}
        onCancel={() => setConfirmWipe(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  optionRow: {
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  actions: {
    gap: Spacing.sm,
  },
});
