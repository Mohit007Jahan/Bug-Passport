import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Plus } from 'lucide-react-native';
import { RootStackParamList } from '../../navigation/types';
import { ScreenContainer } from '../../components/ScreenContainer';
import { SessionCard } from '../../components/SessionCard';
import { SearchField } from '../../components/FilterBar';
import {
  ActionButton,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../../design-system/Primitives';
import { useTheme } from '../../theme/ThemeContext';
import { useDiagnostics } from '../../repositories/DiagnosticContext';
import { InvestigationSession } from '../../types/diagnostics';
import { Spacing } from '../../theme/tokens';

export function InvestigationsScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { repository } = useDiagnostics();

  const [sessions, setSessions] = useState<InvestigationSession[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const list = await repository.getSessions();
      setSessions(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load investigations.');
    } finally {
      setLoading(false);
    }
  }, [repository]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      s =>
        s.title.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.targetPackageName ?? '').toLowerCase().includes(q),
    );
  }, [query, sessions]);

  if (loading) {
    return (
      <ScreenContainer safeBottom={false}>
        <LoadingState message="Loading local investigation history..." />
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

  return (
    <ScreenContainer safeBottom={false}>
      <View style={styles.topActions}>
        <ActionButton
          label="Start New Investigation"
          icon={<Plus size={16} color={colors.onAccent} />}
          onPress={() => navigation.navigate('StartInvestigation')}
        />
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Search sessions by title, ID, or package"
        />
      </View>

      {filtered.length === 0 ? (
        <EmptyState
          title={sessions.length === 0 ? 'No Investigations Stored' : 'No Matching Sessions'}
          message={
            sessions.length === 0
              ? 'Start an investigation to record logs, crash traces, and manual notes.'
              : 'Try clearing your search query.'
          }
          actionLabel={sessions.length === 0 ? 'Start Investigation' : 'Clear Search'}
          onAction={() =>
            sessions.length === 0
              ? navigation.navigate('StartInvestigation')
              : setQuery('')
          }
        />
      ) : (
        filtered.map(session => (
          <SessionCard
            key={session.id}
            session={session}
            onPress={() =>
              navigation.navigate(
                session.status === 'ACTIVE'
                  ? 'ActiveInvestigation'
                  : 'InvestigationDetails',
                { sessionId: session.id },
              )
            }
          />
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topActions: {
    gap: Spacing.sm,
  },
});
