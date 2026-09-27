/**
 * Jest setup for REPLOOP.
 *
 * The suite deliberately targets pure logic and the local store's merge
 * rules — the parts where a silent regression would corrupt an athlete's
 * training or nutrition history. Nothing here renders React Native.
 */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.cjs'],
  testMatch: ['<rootDir>/src/**/*.test.ts', '<rootDir>/src/**/*.test.tsx'],
  // lucide-react-native's "react-native"/"import" conditions resolve to .mjs,
  // which Jest does not transform. Its CJS build is the same code.
  moduleNameMapper: {
    '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js',
  },
  // These are node-side modules with no RN runtime; let them resolve normally.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|lucide-react-native|react-native-reanimated|react-native-gesture-handler))',
  ],
  collectCoverageFrom: ['src/lib/**/*.ts', 'src/db/**/*.ts', '!src/**/*.test.ts'],
};
