import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, FileArchive, FileCode, FileText } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import {
  ActionButton,
  DiagnosticCard,
  MetadataRow,
  SectionHeader,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { ExportFormat, ExportResult, RedactionConfig } from '../../types/diagnostics';
import { Radii, Spacing, Typography } from '../../theme/tokens';
import { formatBytes } from '../../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'Export'>;

const FORMATS: { id: ExportFormat; title: string; detail: string; icon: typeof FileText }[] = [
  {
    id: 'TXT',
    title: 'Plain-Text Report (.txt)',
    detail: 'Human-readable report for issue trackers, emails, and support teams.',
    icon: FileText,
  },
  {
    id: 'JSON',
    title: 'Structured JSON Report (.json)',
    detail: 'Machine-readable schema with metadata, timeline, and crash fields.',
    icon: FileCode,
  },
  {
    id: 'ZIP',
    title: 'ZIP Evidence Package (.zip)',
    detail: 'Archive containing report, selected logs, structured JSON, and approved screenshots.',
    icon: FileArchive,
  },
];

export function ExportScreen({ route }: Props) {
  const { sessionId } = route.params;
  const { colors } = useTheme();
  const { repository } = useDiagnostics();

  const [format, setFormat] = useState<ExportFormat>('ZIP');
  const [includeScreenshots, setIncludeScreenshots] = useState(true);
  const [confirmedReview, setConfirmedReview] = useState(false);
  const [config, setConfig] = useState<RedactionConfig | null>(null);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    repository.getRedactionConfig().then(setConfig).catch(() => {});
  }, [repository]);

  const handleExport = async () => {
    if (!confirmedReview) return;
    setExporting(true);
    setError(null);
    setResult(null);
    try {
      const effectiveConfig = config ?? (await repository.getRedactionConfig());
      setConfig(effectiveConfig);
      const res = await repository.exportReport(
        sessionId,
        format,
        includeScreenshots,
        effectiveConfig,
      );
      setResult(res);
      if (!res.success && res.errorMessage) {
        setError(res.errorMessage);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = async () => {
    try {
      await repository.cancelExport();
    } catch {
      // Safe fallback
    }
    setExporting(false);
  };

  return (
    <ScreenContainer>
      <SectionHeader title="Select Export Format" />
      <DiagnosticCard>
        {FORMATS.map(item => {
          const selected = item.id === format;
          const IconComp = item.icon;
          return (
            <Pressable
              key={item.id}
              onPress={() => setFormat(item.id)}
              style={[
                styles.formatRow,
                {
                  borderColor: selected ? colors.accent : colors.border,
                  backgroundColor: selected
                    ? colors.accentSubtle
                    : colors.surfaceInset,
                },
              ]}>
              <IconComp
                size={20}
                color={selected ? colors.accent : colors.textSecondary}
              />
              <View style={styles.formatText}>
                <Text style={[Typography.h3, { color: colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  {item.detail}
                </Text>
              </View>
            </Pressable>
          );
        })}

        {format === 'ZIP' ? (
          <View style={styles.switchRow}>
            <Text style={[Typography.body, { color: colors.textPrimary }]}>
              Include user-selected screenshots
            </Text>
            <Switch
              value={includeScreenshots}
              onValueChange={setIncludeScreenshots}
              trackColor={{ false: colors.border, true: colors.accent }}
            />
          </View>
        ) : null}
      </DiagnosticCard>

      <WarningBanner
        tone="warning"
        title="Confirm Before Exporting"
        message="Unrestricted raw device logs are excluded by default. Confirm that you inspected the redacted preview before sharing."
      />

      <DiagnosticCard>
        <View style={styles.switchRow}>
          <Text style={[Typography.h3, styles.confirmLabel, { color: colors.textPrimary }]}>
            I have reviewed the redacted preview and approve exporting this file locally
          </Text>
          <Switch
            value={confirmedReview}
            onValueChange={setConfirmedReview}
            trackColor={{ false: colors.border, true: colors.accent }}
          />
        </View>
      </DiagnosticCard>

      {error ? (
        <WarningBanner tone="error" title="Export Error" message={error} />
      ) : null}

      {result && result.success ? (
        <DiagnosticCard style={{ borderColor: colors.success }}>
          <View style={styles.successHeader}>
            <CheckCircle2 size={20} color={colors.success} />
            <Text style={[Typography.h3, { color: colors.success }]}>
              Export Ready
            </Text>
          </View>
          <MetadataRow label="Filename" value={result.fileName} mono />
          <MetadataRow label="Format" value={result.format} />
          <MetadataRow label="Size" value={formatBytes(result.bytesWritten)} mono />
          {result.errorMessage ? (
            <Text style={[Typography.caption, { color: colors.textSecondary }]}>
              {result.errorMessage}
            </Text>
          ) : null}
        </DiagnosticCard>
      ) : null}

      <View style={styles.actions}>
        <ActionButton
          label={`Export ${format} Package`}
          disabled={!confirmedReview}
          loading={exporting}
          onPress={handleExport}
        />
        {exporting ? (
          <ActionButton
            label="Cancel Export"
            variant="danger"
            onPress={handleCancel}
          />
        ) : null}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  formatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  formatText: {
    flex: 1,
    gap: 2,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  confirmLabel: {
    flex: 1,
  },
  successHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  actions: {
    gap: Spacing.sm,
  },
});
