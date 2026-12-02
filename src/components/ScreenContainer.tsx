import React from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { Spacing } from '../theme/tokens';

export function ScreenContainer({
  children,
  scroll = true,
  safeTop = false,
  safeBottom = true,
  style,
  contentContainerStyle,
  testID,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  safeTop?: boolean;
  safeBottom?: boolean;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
  testID?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const topPad = safeTop ? insets.top : 0;

  if (!scroll) {
    return (
      <View
        testID={testID}
        style={[
          styles.base,
          {
            backgroundColor: colors.background,
            paddingTop: topPad,
            paddingBottom: safeBottom ? insets.bottom : 0,
          },
          style,
        ]}>
        {children}
      </View>
    );
  }

  return (
    <ScrollView
      testID={testID}
      style={[styles.base, { backgroundColor: colors.background }, style]}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: Spacing.md + topPad,
          paddingBottom: safeBottom
            ? Math.max(insets.bottom, Spacing.lg)
            : Spacing.md,
        },
        contentContainerStyle,
      ]}
      keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  base: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
});
