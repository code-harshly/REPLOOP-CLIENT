/* eslint-env jest */

// AsyncStorage is a native module; back it with an in-memory map so the local
// store can be exercised end to end (write -> read -> wipe).
//
// The backing map lives on globalThis rather than inside the factory: tests
// call jest.resetModules() to get a fresh localDb singleton, which re-requires
// this mock. A factory-local Map would hand each module instance its own store,
// so a write through localDb would be invisible to the test's own import.
const store = (globalThis.__reploopAsyncStorageStore ??= new Map());

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
    setItem: jest.fn(async (k, v) => {
      store.set(k, v);
    }),
    removeItem: jest.fn(async (k) => {
      store.delete(k);
    }),
    clear: jest.fn(async () => {
      store.clear();
    }),
    getAllKeys: jest.fn(async () => Array.from(store.keys())),
  },
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    isConfigured: jest.fn(async () => false),
    configure: jest.fn(),
    setLogLevel: jest.fn(),
    getAppUserID: jest.fn(async () => 'anonymous'),
    isAnonymous: jest.fn(async () => true),
    logIn: jest.fn(),
    logOut: jest.fn(),
    getCustomerInfo: jest.fn(async () => ({ entitlements: { active: {} } })),
    getOfferings: jest.fn(async () => ({ current: null, all: {} })),
    purchasePackage: jest.fn(async () => ({ customerInfo: { entitlements: { active: {} } } })),
    restorePurchases: jest.fn(async () => ({ entitlements: { active: {} } })),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
  },
  LOG_LEVEL: { DEBUG: 0, ERROR: 1 },
}));

afterEach(() => {
  store.clear();
});
