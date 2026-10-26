import AsyncStorage from '@react-native-async-storage/async-storage';

class SafeStorage {
  private memoryMap = new Map<string, string>();

  public async getItem(key: string): Promise<string | null> {
    try {
      const val = await AsyncStorage.getItem(key);
      if (val !== null && val !== undefined) return val;
      return this.memoryMap.get(key) ?? null;
    } catch {
      return this.memoryMap.get(key) ?? null;
    }
  }

  public async setItem(key: string, value: string): Promise<void> {
    this.memoryMap.set(key, value);
    try {
      await AsyncStorage.setItem(key, value);
    } catch {
      // fallback to memoryMap
    }
  }

  public async removeItem(key: string): Promise<void> {
    this.memoryMap.delete(key);
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // fallback to memoryMap
    }
  }

  public async getAllKeys(): Promise<string[]> {
    try {
      return [...await AsyncStorage.getAllKeys()];
    } catch {
      return [...this.memoryMap.keys()];
    }
  }
}

export const safeStorage = new SafeStorage();
