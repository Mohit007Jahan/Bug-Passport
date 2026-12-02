import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { Radii, Spacing, Typography } from '../theme/tokens';

export interface FilterChipOption<T extends string> {
  value: T;
  label: string;
}

export function SearchField({
  value,
  onChangeText,
  placeholder = 'Search...',
  testID,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.searchBox,
        { backgroundColor: colors.surfaceInset, borderColor: colors.border },
      ]}>
      <Search size={16} color={colors.textMuted} />
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        style={[Typography.body, styles.input, { color: colors.textPrimary }]}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}>
          <X size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function FilterChipRow<T extends string>({
  options,
  selected,
  onToggle,
}: {
  options: FilterChipOption<T>[];
  selected: T[];
  onToggle: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}>
      {options.map(option => {
        const active = selected.includes(option.value);
        return (
          <Pressable
            key={option.value}
            onPress={() => onToggle(option.value)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? colors.accentSubtle : colors.surface,
                borderColor: active ? colors.accent : colors.border,
              },
            ]}>
            <Text
              style={[
                Typography.caption,
                {
                  color: active ? colors.accent : colors.textSecondary,
                  fontWeight: active ? '600' : '400',
                },
              ]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    height: 42,
    gap: Spacing.xs,
  },
  input: {
    flex: 1,
    paddingVertical: 0,
  },
  chipRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
});
