import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import App from '../App';
import { SampleDiagnosticRepository } from '../src/repositories/SampleDiagnosticData';

jest.setTimeout(15000);

describe('Bug Passport UI Integration & Flows', () => {
  it('renders Onboarding and enters Studio cleanly', async () => {
    const repo = new SampleDiagnosticRepository();
    const { getByText, queryByText, unmount } = render(
      <App repository={repo} initialRouteName="Onboarding" />,
    );
    expect(queryByText('Interface Recovery Required')).toBeNull();
    expect(getByText('Observed Facts Over Guesswork')).toBeTruthy();

    fireEvent.press(getByText('Skip Walkthrough'));
    await waitFor(() => {
      expect(getByText('Start Investigation')).toBeTruthy();
    });
    unmount();
  });

  it('navigates Dashboard -> Shizuku Setup -> Capability Center', async () => {
    const repo = new SampleDiagnosticRepository();
    const { getByText, unmount } = render(
      <App
        repository={repo}
        initialRouteName="MainTabs"
        initialOnboardingCompleted
      />,
    );

    await waitFor(() => {
      expect(getByText('Sample Hardware UI Development Harness')).toBeTruthy();
    });

    fireEvent.press(getByText('Shizuku Setup'));
    await waitFor(() => {
      expect(getByText('Shizuku Service Connection')).toBeTruthy();
    });

    fireEvent.press(getByText('Open Capability Matrix'));
    await waitFor(() => {
      expect(getByText('Verified Runtime Capabilities')).toBeTruthy();
      expect(getByText('System-Wide Logcat Buffers')).toBeTruthy();
    });
    unmount();
  });

  it('requires explicit consent before starting an investigation and transitions to Active', async () => {
    const repo = new SampleDiagnosticRepository();
    const { getByText, getByTestId, unmount } = render(
      <App
        repository={repo}
        initialRouteName="MainTabs"
        initialOnboardingCompleted
      />,
    );

    await waitFor(() => {
      expect(getByText('Start Investigation')).toBeTruthy();
    });
    fireEvent.press(getByText('Start Investigation'));

    await waitFor(() => {
      expect(getByText('Explicit Collection Consent')).toBeTruthy();
    });

    fireEvent(getByTestId('consent-switch'), 'valueChange', true);
    fireEvent.press(getByTestId('submit-start-investigation'));

    await waitFor(() => {
      expect(getByText('Stop & Finalize Investigation')).toBeTruthy();
    });
    unmount();
  });

  it('redacts sensitive tokens in Report Preview before proceeding to Export', async () => {
    const repo = new SampleDiagnosticRepository();
    const { getByText, queryByText, unmount } = render(
      <App
        repository={repo}
        initialRouteName="ReportPreview"
        initialOnboardingCompleted
      />,
    );

    await waitFor(() => {
      expect(getByText('Redacted Report Preview')).toBeTruthy();
    });

    expect(queryByText(/alex@example\.com/)).toBeNull();
    expect(queryByText(/eyJhbGciOiJIUzI1NiJ9/)).toBeNull();

    fireEvent.press(getByText('Proceed to Export'));
    await waitFor(() => {
      expect(getByText('Select Export Format')).toBeTruthy();
    });
    unmount();
  });

  it('skips Onboarding on Splash when onboarding was already persisted', async () => {
    const repo = new SampleDiagnosticRepository();
    await repo.setOnboardingCompleted(true);
    await repo.setThemeMode('light');
    const { getByText, queryByText, unmount } = render(
      <App repository={repo} initialRouteName="Splash" />,
    );

    await waitFor(() => {
      expect(getByText('Start Investigation')).toBeTruthy();
    });
    expect(queryByText('Observed Facts Over Guesswork')).toBeNull();
    unmount();
  });
});
