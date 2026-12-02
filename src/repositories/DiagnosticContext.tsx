import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import NativeDiagnosticModule from '../../specs/NativeDiagnosticModule';
import { DiagnosticRepository } from './DiagnosticRepository';
import { NativeDiagnosticRepository } from './NativeDiagnosticRepository';

interface DiagnosticContextValue {
  repository: DiagnosticRepository;
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;
  hasCompletedOnboarding: boolean;
  completeOnboarding: () => void;
  setHasCompletedOnboardingState: (completed: boolean) => void;
}

const DiagnosticContext = createContext<DiagnosticContextValue | null>(null);

export function DiagnosticProvider({
  children,
  repository: providedRepo,
  initialOnboardingCompleted = false,
}: {
  children: React.ReactNode;
  repository?: DiagnosticRepository;
  initialOnboardingCompleted?: boolean;
}) {
  const repository = useMemo(() => {
    if (providedRepo) return providedRepo;
    if (NativeDiagnosticModule) return new NativeDiagnosticRepository();
    throw new Error(
      'NativeDiagnosticModule is not available. Bug Passport requires the native Android diagnostic bridge.',
    );
  }, [providedRepo]);

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(
    initialOnboardingCompleted,
  );

  const completeOnboarding = useCallback(() => {
    setHasCompletedOnboarding(true);
    repository.setOnboardingCompleted(true).catch(() => {});
  }, [repository]);

  const value = useMemo<DiagnosticContextValue>(
    () => ({
      repository,
      activeSessionId,
      setActiveSessionId,
      hasCompletedOnboarding,
      completeOnboarding,
      setHasCompletedOnboardingState: setHasCompletedOnboarding,
    }),
    [repository, activeSessionId, hasCompletedOnboarding, completeOnboarding],
  );

  return (
    <DiagnosticContext.Provider value={value}>
      {children}
    </DiagnosticContext.Provider>
  );
}

export function useDiagnostics(): DiagnosticContextValue {
  const ctx = useContext(DiagnosticContext);
  if (!ctx) {
    throw new Error('useDiagnostics must be used inside DiagnosticProvider');
  }
  return ctx;
}
