import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  RouteProp,
  useFocusEffect,
  useIsFocused,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowDownToLine,
  Copy,
  FileOutput,
  Pause,
  Play,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react-native';
import { MainTabParamList, RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { FilterChipRow, SearchField } from '../../components/FilterBar';
import { LogRow } from '../../components/LogRow';
import {
  ActionButton,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  StatusBadge,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { LogEntry, LogPriority, ShizukuStatus } from '../../types/diagnostics';
import { filterLogEntries } from '../../utils/logFilter';
import { Radii, Spacing, Typography } from '../../theme/tokens';

const PRIORITIES: { value: LogPriority; label: string }[] = [
  { value: 'V', label: 'V' },
  { value: 'D', label: 'D' },
  { value: 'I', label: 'I' },
  { value: 'W', label: 'W' },
  { value: 'E', label: 'E' },
  { value: 'F', label: 'F' },
];

export function LiveLogsScreen() {
  const { colors } = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<MainTabParamList, 'LiveLogsTab'>>();
  const isFocused = useIsFocused();
  const { repository, activeSessionId } = useDiagnostics();
  const sessionId = route.params?.sessionId ?? activeSessionId;
  const isViewingHistorical =
    Boolean(route.params?.sessionId) &&
    route.params?.sessionId !== activeSessionId;

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [shizuku, setShizuku] = useState<ShizukuStatus | null>(null);
  const [paused, setPaused] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [selectedPriorities, setSelectedPriorities] = useState<LogPriority[]>([
    'V',
    'D',
    'I',
    'W',
    'E',
    'F',
  ]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [inspectedEntry, setInspectedEntry] = useState<LogEntry | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const listRef = useRef<FlatList<LogEntry>>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;
  const isHistoricalRef = useRef(isViewingHistorical);
  isHistoricalRef.current = isViewingHistorical;

  const load = useCallback(async () => {
    try {
      setError(null);
      const [initial, shiz] = await Promise.all([
        repository.getLogsForSession(sessionId),
        repository.getShizukuStatus(),
      ]);
      // Deduplicate by id safely
      const map = new Map<string, LogEntry>();
      initial.forEach(entry => map.set(entry.id, entry));
      setLogs(Array.from(map.values()));
      setShizuku(shiz);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load logs.');
    } finally {
      setLoading(false);
    }
  }, [repository, sessionId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const unsubLogs = repository.subscribeToLiveLogs(batch => {
      if (pausedRef.current || isHistoricalRef.current || batch.length === 0) {
        return;
      }
      setLogs(prev => {
        const seen = new Set(prev.map(item => item.id));
        const additions = batch.filter(entry => {
          if (seen.has(entry.id)) return false;
          seen.add(entry.id);
          return true;
        });
        if (additions.length === 0) return prev;
        const merged = [...prev, ...additions];
        return merged.length > 5000
          ? merged.slice(merged.length - 5000)
          : merged;
      });
    });
    const unsubShizuku = repository.subscribeToShizukuChanges(next => {
      setShizuku(next);
    });
    return () => {
      unsubLogs();
      unsubShizuku();
    };
  }, [repository]);

  const filtered = useMemo(
    () =>
      filterLogEntries(logs, {
        priorities: selectedPriorities,
        tagQuery: tagFilter,
        textQuery: query,
      }),
    [logs, query, selectedPriorities, tagFilter],
  );

  useEffect(() => {
    if (autoScroll && isFocusedRef.current && filtered.length > 0 && !paused) {
      const handle = requestAnimationFrame(() => {
        listRef.current?.scrollToEnd({ animated: false });
      });
      return () => cancelAnimationFrame(handle);
    }
  }, [autoScroll, filtered.length, paused]);

  const togglePriority = useCallback((p: LogPriority) => {
    setSelectedPriorities(prev =>
      prev.includes(p) ? prev.filter(x => x !== p) : [...prev, p],
    );
  }, []);

  const toggleSelectEntry = useCallback((entry: LogEntry) => {
    setStatusNote(null);
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(entry.id)) next.delete(entry.id);
      else next.add(entry.id);
      return next;
    });
  }, []);

  const handleRowPress = useCallback(
    (entry: LogEntry) => {
      setSelectedIds(prev => {
        if (prev.size > 0) {
          const next = new Set(prev);
          if (next.has(entry.id)) next.delete(entry.id);
          else next.add(entry.id);
          return next;
        }
        setInspectedEntry(entry);
        return prev;
      });
    },
    [],
  );

  const handleCopySelected = useCallback(() => {
    const chosen = logs.filter(l => selectedIds.has(l.id));
    if (chosen.length === 0) return;
    const text = chosen
      .map(l => `${l.formattedTime} ${l.priority}/${l.tag}: ${l.message}`)
      .join('\n');
    repository.copyToClipboard(text);
    setStatusNote(`Copied ${chosen.length} log line(s) to clipboard.`);
  }, [logs, repository, selectedIds]);

  const handleClear = useCallback(async () => {
    try {
      await repository.clearVisibleLogs(sessionId);
      setLogs([]);
      setSelectedIds(new Set());
      setStatusNote(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to clear logs.');
    }
  }, [repository, sessionId]);

  const activeFilterCount =
    (tagFilter.trim() ? 1 : 0) + (6 - selectedPriorities.length);

  if (loading) {
    return (
      <ScreenContainer safeBottom={false}>
        <LoadingState message="Connecting to log stream..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer safeBottom={false}>
        <ErrorState message={error} onRetry={load} />
      </ScreenContainer>
    );
  }

  const shizukuAuthorized = shizuku?.connectionState === 'AUTHORIZED';

  return (
    <ScreenContainer scroll={false} safeBottom={false}>
      <View
        style={[
          styles.toolbar,
          { backgroundColor: colors.surface, borderBottomColor: colors.border },
        ]}>
        <View style={styles.toolbarRow}>
          <View style={styles.badgeGroup}>
            <StatusBadge
              label={
                isViewingHistorical
                  ? `ARCHIVE · ${filtered.length}`
                  : paused
                  ? 'PAUSED'
                  : `LIVE · ${filtered.length}`
              }
              tone={
                isViewingHistorical
                  ? 'neutral'
                  : paused
                  ? 'warning'
                  : 'accent'
              }
            />
          </View>
          <View style={styles.toolbarButtons}>
            {!isViewingHistorical ? (
              <Pressable
                accessibilityLabel={paused ? 'Resume stream' : 'Pause stream'}
                onPress={() => setPaused(p => !p)}
                style={[styles.iconBtn, { borderColor: colors.border }]}>
                {paused ? (
                  <Play size={16} color={colors.success} />
                ) : (
                  <Pause size={16} color={colors.warning} />
                )}
              </Pressable>
            ) : null}
            <Pressable
              accessibilityLabel="Toggle filters"
              onPress={() => setFiltersOpen(f => !f)}
              style={[
                styles.iconBtn,
                {
                  borderColor:
                    filtersOpen || activeFilterCount > 0
                      ? colors.accent
                      : colors.border,
                  backgroundColor:
                    filtersOpen || activeFilterCount > 0
                      ? colors.accentSubtle
                      : 'transparent',
                },
              ]}>
              <SlidersHorizontal
                size={16}
                color={
                  filtersOpen || activeFilterCount > 0
                    ? colors.accent
                    : colors.textSecondary
                }
              />
            </Pressable>
            <Pressable
              accessibilityLabel="Toggle auto-scroll"
              onPress={() => {
                setAutoScroll(a => !a);
                if (filtered.length > 0) {
                  listRef.current?.scrollToEnd({ animated: true });
                }
              }}
              style={[
                styles.iconBtn,
                {
                  borderColor: autoScroll ? colors.accent : colors.border,
                  backgroundColor: autoScroll
                    ? colors.accentSubtle
                    : 'transparent',
                },
              ]}>
              <ArrowDownToLine
                size={16}
                color={autoScroll ? colors.accent : colors.textMuted}
              />
            </Pressable>
            <Pressable
              accessibilityLabel="Clear visible logs"
              onPress={handleClear}
              style={[styles.iconBtn, { borderColor: colors.border }]}>
              <Trash2 size={16} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Search log messages..."
        />

        {filtersOpen ? (
          <View style={styles.filterDrawer}>
            <SearchField
              value={tagFilter}
              onChangeText={setTagFilter}
              placeholder="Filter by tag (e.g. AndroidRuntime)"
            />
            <FilterChipRow
              options={PRIORITIES}
              selected={selectedPriorities}
              onToggle={togglePriority}
            />
          </View>
        ) : null}

        {!shizukuAuthorized ? (
          <Pressable
            onPress={() => navigation.navigate('ShizukuSetup')}
            style={[
              styles.sandboxNotice,
              { backgroundColor: colors.warningSubtle, borderColor: colors.warning },
            ]}>
            <Text style={[Typography.caption, { color: colors.warning, flex: 1 }]}>
              Sandbox mode: Own-app logs only. Tap to connect Shizuku for system-wide logs.
            </Text>
          </Pressable>
        ) : null}

        {selectedIds.size > 0 ? (
          <View
            style={[
              styles.selectionBar,
              { backgroundColor: colors.accentSubtle, borderColor: colors.accent },
            ]}>
            <Text style={[Typography.caption, { color: colors.accent }]}>
              {selectedIds.size} selected
            </Text>
            <View style={styles.toolbarButtons}>
              <Pressable onPress={handleCopySelected} style={styles.selAction}>
                <Copy size={14} color={colors.accent} />
                <Text style={[Typography.caption, { color: colors.accent }]}>
                  Copy
                </Text>
              </Pressable>
              {sessionId ? (
                <Pressable
                  onPress={() =>
                    navigation.navigate('Export', { sessionId })
                  }
                  style={styles.selAction}>
                  <FileOutput size={14} color={colors.accent} />
                  <Text style={[Typography.caption, { color: colors.accent }]}>
                    Export
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => {
                  setSelectedIds(new Set());
                  setStatusNote(null);
                }}>
                <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                  Clear
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {statusNote ? (
          <Text style={[Typography.caption, { color: colors.success }]}>
            {statusNote}
          </Text>
        ) : null}
      </View>

      {filtered.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            title="No Matching Log Entries"
            message={
              logs.length === 0
                ? 'Start an investigation from Dashboard to capture live diagnostic logs.'
                : 'Adjust your priority, tag, or text filters.'
            }
            actionLabel={
              logs.length === 0
                ? 'Start Investigation'
                : 'Reset Filters'
            }
            onAction={() => {
              if (logs.length === 0) {
                navigation.navigate('StartInvestigation');
              } else {
                setQuery('');
                setTagFilter('');
                setSelectedPriorities(['V', 'D', 'I', 'W', 'E', 'F']);
              }
            }}
          />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={filtered}
          keyExtractor={item => item.id}
          initialNumToRender={25}
          maxToRenderPerBatch={20}
          windowSize={9}
          removeClippedSubviews
          renderItem={({ item }) => (
            <LogRow
              entry={item}
              selected={selectedIds.has(item.id)}
              selectionMode={selectedIds.size > 0}
              onPress={handleRowPress}
              onLongPress={toggleSelectEntry}
            />
          )}
        />
      )}

      <Modal
        visible={inspectedEntry !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setInspectedEntry(null)}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setInspectedEntry(null)}>
          {inspectedEntry ? (
            <Pressable
              onPress={() => {}}
              style={[
                styles.modalCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[Typography.label, { color: colors.accent }]}>
                LOG ENTRY INSPECTOR
              </Text>
              <MetadataRow label="Time" value={inspectedEntry.formattedTime} mono />
              <MetadataRow label="Tag" value={inspectedEntry.tag} mono />
              <MetadataRow
                label="PID / TID / Level"
                value={`${inspectedEntry.pid}/${inspectedEntry.tid} · ${inspectedEntry.priority} (${inspectedEntry.buffer})`}
                mono
              />
              <ScrollView
                style={[
                  styles.messageScroll,
                  {
                    backgroundColor: colors.surfaceInset,
                    borderColor: colors.border,
                  },
                ]}>
                <Text
                  selectable
                  style={[Typography.monoSmall, { color: colors.textPrimary }]}>
                  {inspectedEntry.message}
                </Text>
              </ScrollView>
              <View style={styles.modalActions}>
                <View style={styles.flexOne}>
                  <ActionButton
                    label="Copy Line"
                    variant="secondary"
                    onPress={() => {
                      repository.copyToClipboard(
                        `${inspectedEntry.formattedTime} ${inspectedEntry.priority}/${inspectedEntry.tag}: ${inspectedEntry.message}`,
                      );
                      setStatusNote('Copied inspected log line to clipboard.');
                      setInspectedEntry(null);
                    }}
                  />
                </View>
                <View style={styles.flexOne}>
                  <ActionButton
                    label="Close"
                    variant="ghost"
                    onPress={() => setInspectedEntry(null)}
                  />
                </View>
              </View>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    padding: Spacing.sm,
    gap: Spacing.xs,
    borderBottomWidth: 1,
  },
  toolbarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  badgeGroup: {
    flex: 1,
  },
  toolbarButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDrawer: {
    gap: Spacing.xs,
  },
  sandboxNotice: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  selAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  emptyWrap: {
    padding: Spacing.md,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  modalCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
    maxHeight: '80%',
  },
  messageScroll: {
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.sm,
    maxHeight: 220,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  flexOne: {
    flex: 1,
  },
});
