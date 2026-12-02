/* eslint-env jest */
import 'react-native-gesture-handler/jestSetup';

jest.mock('react-native-screens', () => {
  const React = require('react');
  const { View } = require('react-native');
  const ScreenContext = React.createContext(null);
  return {
    enableScreens: jest.fn(),
    enableFreeze: jest.fn(),
    screensEnabled: jest.fn(() => true),
    freezeEnabled: jest.fn(() => false),
    isSearchBarAvailableForCurrentPlatform: jest.fn(() => false),
    executeNativeBackPress: jest.fn(),
    useTransitionProgress: jest.fn(() => ({ progress: { value: 1 }, closing: { value: 0 }, goingForward: { value: 1 } })),
    compatibilityFlags: {},
    featureFlags: { experiment: {} },
    ScreenContext,
    Screen: View,
    InnerScreen: View,
    ScreenContainer: View,
    ScreenContentWrapper: View,
    ScreenFooter: View,
    ScreenStack: View,
    ScreenStackItem: View,
    ScreenStackHeaderConfig: View,
    ScreenStackHeaderSubview: View,
    ScreenStackHeaderLeftView: View,
    ScreenStackHeaderRightView: View,
    ScreenStackHeaderCenterView: View,
    ScreenStackHeaderBackButtonImage: View,
    ScreenStackHeaderSearchBarView: View,
    SearchBar: View,
    NativeScreen: View,
    NativeScreenContainer: View,
    NativeScreenNavigationContainer: View,
    FullWindowOverlay: View,
  };
});

jest.mock('react-native-safe-area-context', () => {
  const mockSafeArea = require('react-native-safe-area-context/jest/mock').default;
  return mockSafeArea;
});

jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props: Record<string, unknown>) =>
          React.createElement(View, { ...props, testID: `icon-${String(prop)}` });
      },
    },
  );
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy(
    { __esModule: true },
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        if (prop === 'default') {
          return (props: Record<string, unknown>) => React.createElement(View, props);
        }
        return (props: Record<string, unknown>) => React.createElement(View, props);
      },
    },
  );
});
