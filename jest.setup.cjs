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

afterEach(() => {
  store.clear();
});
