import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstalledPackage } from '../types/diagnostics';
import { useTheme } from '../theme/ThemeContext';
import { Radii, Spacing, Typography } from '../theme/tokens';
import { ActionButton } from '../design-system/Primitives';
import { SearchField } from './FilterBar';

export function AppPickerModal({
  visible,
  packages,
  loading = false,
  selectedPackageName,
  onSelect,
  onClose,
}: {
  visible: boolean;
  packages: InstalledPackage[];
  loading?: boolean;
  selectedPackageName: string | null;
  onSelect: (pkg: InstalledPackage | null) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return packages;
    }
    return packages.filter(
      p =>
        p.appName.toLowerCase().includes(q) ||
        p.packageName.toLowerCase().includes(q),
    );
  }, [packages, query]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[Typography.h2, { color: colors.textPrimary }]}>
            Select Target App / Process
          </Text>
          <ActionButton label="Close" variant="ghost" onPress={onClose} />
        </View>
        <View style={styles.searchWrap}>
          <SearchField
            value={query}
            onChangeText={setQuery}
            placeholder="Filter by app name or package ID"
          />
          <Pressable
            onPress={() => {
              onSelect(null);
              onClose();
            }}
            style={[
              styles.clearOption,
              {
                backgroundColor:
                  selectedPackageName === null
                    ? colors.accentSubtle
                    : colors.surface,
                borderColor: colors.border,
              },
            ]}>
            <Text style={[Typography.h3, { color: colors.textPrimary }]}>
              System-wide / No specific app filter
            </Text>
          </Pressable>
        </View>
        {loading && packages.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={[Typography.body, { color: colors.textSecondary }]}>
              Loading installed packages...
            </Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={item => item.packageName}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={7}
            renderItem={({ item }) => {
              const active = item.packageName === selectedPackageName;
              return (
                <Pressable
                  onPress={() => {
                    onSelect(item);
                    onClose();
                  }}
                  style={[
                    styles.item,
                    {
                      backgroundColor: active
                        ? colors.accentSubtle
                        : colors.surface,
                      borderBottomColor: colors.borderSubtle,
                    },
                  ]}>
                  <View style={styles.itemMeta}>
                    <Text style={[Typography.h3, { color: colors.textPrimary }]}>
                      {item.appName}
                    </Text>
                    <Text style={[Typography.monoSmall, { color: colors.metadata }]}>
                      {item.packageName}
                    </Text>
                  </View>
                  <Text style={[Typography.monoSmall, { color: colors.textMuted }]}>
                    v{item.versionName}
                  </Text>
                </Pressable>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  searchWrap: {
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  clearOption: {
    padding: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  item: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemMeta: {
    flex: 1,
    gap: 2,
  },
  loadingWrap: {
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
});
