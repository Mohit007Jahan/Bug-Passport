import { Platform } from 'react-native';

export type ThemeMode = 'dark' | 'light';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceInset: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentPressed: string;
  accentSubtle: string;
  success: string;
  successSubtle: string;
  warning: string;
  warningSubtle: string;
  error: string;
  errorSubtle: string;
  metadata: string;
  metadataSubtle: string;
  logVerbose: string;
  logDebug: string;
  logInfo: string;
  logWarn: string;
  logError: string;
  logFatal: string;
  onAccent: string;
}

export const DarkColors: ThemeColors = {
  background: '#070A10',
  surface: '#101622',
  surfaceElevated: '#172031',
  surfaceInset: '#0B1018',
  border: '#233044',
  borderSubtle: '#192232',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  accent: '#3B82F6',
  accentPressed: '#2563EB',
  accentSubtle: 'rgba(59, 130, 246, 0.14)',
  success: '#10B981',
  successSubtle: 'rgba(16, 185, 129, 0.14)',
  warning: '#F59E0B',
  warningSubtle: 'rgba(245, 158, 11, 0.14)',
  error: '#EF4444',
  errorSubtle: 'rgba(239, 68, 68, 0.14)',
  metadata: '#38BDF8',
  metadataSubtle: 'rgba(56, 189, 248, 0.14)',
  logVerbose: '#64748B',
  logDebug: '#60A5FA',
  logInfo: '#34D399',
  logWarn: '#FBBF24',
  logError: '#F87171',
  logFatal: '#EF4444',
  onAccent: '#FFFFFF',
};

export const LightColors: ThemeColors = {
  background: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceElevated: '#F8FAFC',
  surfaceInset: '#E8EEF5',
  border: '#CBD5E1',
  borderSubtle: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  accent: '#2563EB',
  accentPressed: '#1D4ED8',
  accentSubtle: 'rgba(37, 99, 235, 0.10)',
  success: '#059669',
  successSubtle: 'rgba(5, 150, 105, 0.10)',
  warning: '#D97706',
  warningSubtle: 'rgba(217, 119, 6, 0.12)',
  error: '#DC2626',
  errorSubtle: 'rgba(220, 38, 38, 0.10)',
  metadata: '#0284C7',
  metadataSubtle: 'rgba(2, 132, 199, 0.10)',
  logVerbose: '#64748B',
  logDebug: '#2563EB',
  logInfo: '#059669',
  logWarn: '#B45309',
  logError: '#DC2626',
  logFatal: '#991B1B',
  onAccent: '#FFFFFF',
};

export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

export const FontFamily = {
  sans: Platform.select({
    android: 'sans-serif',
    default: 'System',
  }),
  sansMedium: Platform.select({
    android: 'sans-serif-medium',
    default: 'System',
  }),
  mono: Platform.select({
    android: 'monospace',
    default: 'Courier',
  }),
} as const;

export const Typography = {
  h1: {
    fontFamily: FontFamily.sansMedium,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  h2: {
    fontFamily: FontFamily.sansMedium,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600' as const,
  },
  h3: {
    fontFamily: FontFamily.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600' as const,
  },
  body: {
    fontFamily: FontFamily.sans,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400' as const,
  },
  caption: {
    fontFamily: FontFamily.sans,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400' as const,
  },
  label: {
    fontFamily: FontFamily.sansMedium,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600' as const,
    letterSpacing: 0.6,
    textTransform: 'uppercase' as const,
  },
  mono: {
    fontFamily: FontFamily.mono,
    fontSize: 12,
    lineHeight: 17,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  monoSmall: {
    fontFamily: FontFamily.mono,
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metric: {
    fontFamily: FontFamily.sansMedium,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700' as const,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
} as const;
