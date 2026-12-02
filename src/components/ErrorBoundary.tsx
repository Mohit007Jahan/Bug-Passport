import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DarkColors, Radii, Spacing, Typography } from '../theme/tokens';
import { appLogger } from '../utils/logger';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    appLogger.error('ErrorBoundary', error.message);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.badge}>RUNTIME BOUNDARY</Text>
          <Text style={styles.title}>Interface Recovery Required</Text>
          <Text style={styles.body}>
            Bug Passport caught an unexpected rendering error. Active native
            diagnostic sessions remain preserved in local storage.
          </Text>
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>{this.state.errorMessage}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            style={styles.button}
            onPress={this.handleReset}>
            <Text style={styles.buttonText}>Reload Interface</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DarkColors.background,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  card: {
    backgroundColor: DarkColors.surface,
    borderWidth: 1,
    borderColor: DarkColors.error,
    borderRadius: Radii.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  badge: {
    ...Typography.label,
    color: DarkColors.error,
  },
  title: {
    ...Typography.h1,
    color: DarkColors.textPrimary,
  },
  body: {
    ...Typography.body,
    color: DarkColors.textSecondary,
  },
  codeBox: {
    backgroundColor: DarkColors.surfaceInset,
    borderRadius: Radii.sm,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: DarkColors.border,
  },
  codeText: {
    ...Typography.monoSmall,
    color: DarkColors.error,
  },
  button: {
    marginTop: Spacing.xs,
    backgroundColor: DarkColors.accent,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  buttonText: {
    ...Typography.h3,
    color: DarkColors.onAccent,
  },
});
