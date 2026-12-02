import React, { useCallback, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Copy, FileOutput, X } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import {
  ActionButton,
  DiagnosticCard,
  EmptyState,
  ErrorState,
  LoadingState,
  SectionHeader,
  StatusBadge,
  WarningBanner,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import {
  InvestigationSession,
  RedactionCategory,
  RedactionConfig,
  RedactionPreviewResult,
} from '../../types/diagnostics';
import { Radii, Spacing, Typography } from '../../theme/tokens';

const CATEGORY_LABELS: { key: RedactionCategory; label: string }[] = [
  { key: 'AUTH_TOKEN', label: 'Bearer / Auth Tokens' },
  { key: 'API_KEY', label: 'API Keys & Secrets' },
  { key: 'PASSWORD', label: 'Password Key-Value Pairs' },
  { key: 'EMAIL', label: 'Email Addresses' },
  { key: 'PHONE', label: 'Phone Numbers' },
  { key: 'IP_ADDRESS', label: 'IP Addresses' },
  { key: 'SESSION_ID', label: 'Session / Cookie IDs' },
  { key: 'PERSONAL_PATH', label: 'Personal File Paths' },
];

const COLLAPSED_PREVIEW_CHARS = 12000;

export function ReportPreviewScreen() {
  const { colors } = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute();
  const params = (route.params as { sessionId?: string } | undefined) ?? {};
  const isTabRoute = route.name === 'ReportsTab';
  const { repository, activeSessionId } = useDiagnostics();

  const [sessions, setSessions] = useState<InvestigationSession[]>([]);
  const [targetSessionId, setTargetSessionId] = useState<string | null>(
    params.sessionId ?? activeSessionId ?? null,
  );
  const [config, setConfig] = useState<RedactionConfig | null>(null);
  const [customTermInput, setCustomTermInput] = useState('');
  const [preview, setPreview] = useState<RedactionPreviewResult | null>(null);
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const targetSessionIdRef = useRef(targetSessionId);
  targetSessionIdRef.current = targetSessionId;

  const loadForSession = useCallback(
    async (explicitSid?: string | null) => {
      try {
        setError(null);
        const [allSessions, cfg] = await Promise.all([
          repository.getSessions(),
          repository.getRedactionConfig(),
        ]);
        setSessions(allSessions);
        setConfig(cfg);

        const currentTarget = targetSessionIdRef.current;
        const candidate =
          explicitSid ??
          params.sessionId ??
          (currentTarget && allSessions.some(s => s.id === currentTarget)
            ? currentTarget
            : null) ??
          activeSessionId ??
          allSessions[0]?.id ??
          null;

        targetSessionIdRef.current = candidate;
        setTargetSessionId(candidate);
        if (candidate) {
          const res = await repository.previewRedaction(candidate, cfg);
          setPreview(res);
        } else {
          setPreview(null);
        }
      } catch (e) {
        setError(
          e instanceof Error ? e.message : 'Unable to generate report preview.',
        );
      } finally {
        setLoading(false);
      }
    },
    [activeSessionId, params.sessionId, repository],
  );

  useFocusEffect(
    useCallback(() => {
      loadForSession();
    }, [loadForSession]),
  );

  const applyConfig = async (next: RedactionConfig) => {
    const prevCfg = config;
    setConfig(next);
    setUpdating(true);
    setError(null);
    try {
      await repository.saveRedactionConfig(next);
      if (targetSessionId) {
        const res = await repository.previewRedaction(targetSessionId, next);
        setPreview(res);
      }
    } catch (e) {
      if (prevCfg) setConfig(prevCfg);
      setError(
        e instanceof Error ? e.message : 'Unable to update redaction preview.',
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleCategory = (cat: RedactionCategory) => {
    if (!config || updating) return;
    applyConfig({
      ...config,
      enabledCategories: {
        ...config.enabledCategories,
        [cat]: !config.enabledCategories[cat],
      },
    });
  };

  const handleAddCustomTerm = () => {
    if (!config || updating || !customTermInput.trim()) return;
    const term = customTermInput.trim();
    if (!config.customTerms.includes(term)) {
      applyConfig({
        ...config,
        customTerms: [...config.customTerms, term],
      });
    }
    setCustomTermInput('');
  };

  const handleRemoveCustomTerm = (term: string) => {
    if (!config || updating) return;
    applyConfig({
      ...config,
      customTerms: config.customTerms.filter(t => t !== term),
    });
  };

  if (loading) {
    return (
      <ScreenContainer safeBottom={!isTabRoute}>
        <LoadingState message="Running privacy redaction & report preview..." />
      </ScreenContainer>
    );
  }

  if (error && !preview) {
    return (
      <ScreenContainer safeBottom={!isTabRoute}>
        <ErrorState message={error} onRetry={() => loadForSession()} />
      </ScreenContainer>
    );
  }

  if (!targetSessionId || !preview || !config) {
    return (
      <ScreenContainer safeBottom={!isTabRoute}>
        <EmptyState
          title="No Investigation Available"
          message="Complete an investigation before generating and previewing a Bug Passport report."
          actionLabel="Start Investigation"
          onAction={() => navigation.navigate('StartInvestigation')}
        />
      </ScreenContainer>
    );
  }

  const isTruncated =
    !showFullPreview && preview.redactedText.length > COLLAPSED_PREVIEW_CHARS;
  const displayedText = isTruncated
    ? `${preview.redactedText.slice(0, COLLAPSED_PREVIEW_CHARS)}\n\n... [Preview capped at ${COLLAPSED_PREVIEW_CHARS} characters for responsiveness — tap Show Full Report below]`
    : preview.redactedText;

  return (
    <ScreenContainer safeBottom={!isTabRoute}>
      {isTabRoute && sessions.length > 1 ? (
        <View style={styles.sessionPickerWrap}>
          <Text style={[Typography.label, { color: colors.textMuted }]}>
            SELECT INVESTIGATION
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sessionChipRow}>
            {sessions.slice(0, 8).map(sess => {
              const active = sess.id === targetSessionId;
              return (
                <Pressable
                  key={sess.id}
                  onPress={() => loadForSession(sess.id)}
                  style={[
                    styles.sessionChip,
                    {
                      backgroundColor: active
                        ? colors.accentSubtle
                        : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}>
                  <Text
                    numberOfLines={1}
                    style={[
                      Typography.caption,
                      {
                        color: active ? colors.accent : colors.textPrimary,
                        fontWeight: active ? '600' : '400',
                      },
                    ]}>
                    {sess.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <WarningBanner
        tone="warning"
        title="Automated Redaction Disclaimer"
        message="Automated rules catch common secrets, tokens, emails, and paths, but cannot guarantee 100% anonymization. Review the preview below before exporting."
      />

      {error ? (
        <WarningBanner tone="error" title="Update Warning" message={error} />
      ) : null}

      <DiagnosticCard>
        <View style={styles.rowBetween}>
          <StatusBadge
            label={`${preview.totalReplacements} REDACTED MATCH(ES)`}
            tone={preview.totalReplacements > 0 ? 'success' : 'neutral'}
          />
          <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
            {targetSessionId}
          </Text>
        </View>
        {preview.findings.slice(0, 5).map(f => (
          <Text
            key={f.id}
            style={[Typography.monoSmall, { color: colors.metadata }]}>
            • [{f.category}] {f.previewMasked} (len {f.originalLength})
          </Text>
        ))}
      </DiagnosticCard>

      <SectionHeader title="Redaction Rules & Manual Terms" />
      <DiagnosticCard>
        {CATEGORY_LABELS.map(item => (
          <View
            key={item.key}
            style={[
              styles.toggleRow,
              { borderBottomColor: colors.borderSubtle },
            ]}>
            <Text style={[Typography.body, { color: colors.textPrimary }]}>
              {item.label}
            </Text>
            <Switch
              disabled={updating}
              value={config.enabledCategories[item.key]}
              onValueChange={() => handleToggleCategory(item.key)}
              trackColor={{ false: colors.border, true: colors.accent }}
            />
          </View>
        ))}
        <View style={styles.customRow}>
          <TextInput
            value={customTermInput}
            onChangeText={setCustomTermInput}
            placeholder="Add custom term to redact..."
            placeholderTextColor={colors.textMuted}
            style={[
              Typography.body,
              styles.customInput,
              {
                backgroundColor: colors.surfaceInset,
                borderColor: colors.border,
                color: colors.textPrimary,
              },
            ]}
          />
          <ActionButton
            label="Redact"
            variant="secondary"
            loading={updating}
            onPress={handleAddCustomTerm}
          />
        </View>
        {config.customTerms.length > 0 ? (
          <View style={styles.customTermsWrap}>
            {config.customTerms.map(term => (
              <Pressable
                key={term}
                onPress={() => handleRemoveCustomTerm(term)}
                style={[
                  styles.termChip,
                  {
                    backgroundColor: colors.surfaceInset,
                    borderColor: colors.border,
                  },
                ]}>
                <Text
                  style={[Typography.monoSmall, { color: colors.textPrimary }]}>
                  {term}
                </Text>
                <X size={12} color={colors.textMuted} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </DiagnosticCard>

      <SectionHeader
        title="Redacted Report Preview"
        rightSlot={
          <Pressable
            onPress={() => {
              repository.copyToClipboard(preview.redactedText);
              setCopiedNotice(true);
            }}
            style={styles.copyBtn}>
            <Copy size={14} color={colors.accent} />
            <Text style={[Typography.caption, { color: colors.accent }]}>
              {copiedNotice ? 'Copied' : 'Copy'}
            </Text>
          </Pressable>
        }
      />
      <DiagnosticCard style={{ backgroundColor: colors.surfaceInset }}>
        <Text
          selectable
          style={[Typography.monoSmall, { color: colors.textPrimary }]}>
          {displayedText}
        </Text>
        {isTruncated ? (
          <ActionButton
            label={`Show Full Report (${preview.redactedText.length} chars)`}
            variant="secondary"
            onPress={() => setShowFullPreview(true)}
          />
        ) : null}
      </DiagnosticCard>

      <ActionButton
        label="Proceed to Export"
        icon={<FileOutput size={16} color={colors.onAccent} />}
        onPress={() =>
          navigation.navigate('Export', { sessionId: targetSessionId })
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sessionPickerWrap: {
    gap: Spacing.xs,
  },
  sessionChipRow: {
    gap: Spacing.xs,
  },
  sessionChip: {
    maxWidth: 200,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  customRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  customInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  customTermsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  termChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
