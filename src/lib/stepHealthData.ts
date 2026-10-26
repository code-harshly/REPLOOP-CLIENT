import { Platform } from 'react-native';
import { safeStorage } from '../storage/storageAdapter';

export interface DaySteps {
  day: string;
  steps: number;
  date: string;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STEP_PERMISSION = { accessType: 'read' as const, recordType: 'Steps' as const };
const HEALTHKIT_STEP_TYPE = 'HKQuantityTypeIdentifierStepCount';
const HEALTHKIT_ACCESS_KEY = 'reploop_healthkit_steps_access_requested';

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const startOfDay = (date: Date) => {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
};

const nextDay = (date: Date) => {
  const next = new Date(date);
  next.setDate(next.getDate() + 1);
  return next;
};

export function buildLocalStepWeek(today = new Date()): DaySteps[] {
  const todayStart = startOfDay(today);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(todayStart);
    date.setDate(todayStart.getDate() - (6 - index));
    return { day: DAY_NAMES[date.getDay()], date: dateKey(date), steps: 0 };
  });
}

let permissionRequest: Promise<boolean> | null = null;

export function requestStepHealthPermission(): Promise<boolean> {
  if (!permissionRequest) {
    const pending = requestStepHealthPermissionForPlatform().catch((error) => {
      console.warn('[steps] Health data permission request failed:', error);
      return false;
    });
    permissionRequest = pending;
    void pending.then(() => {
      if (permissionRequest === pending) permissionRequest = null;
    });
  }
  return permissionRequest;
}

export async function hasStepHealthAccess(): Promise<boolean> {
  if (Platform.OS === 'android') {
    const healthConnect = await import('react-native-health-connect');
    const status = await healthConnect.getSdkStatus();
    if (status !== healthConnect.SdkAvailabilityStatus.SDK_AVAILABLE) return false;
    if (!(await healthConnect.initialize())) return false;
    const granted = await healthConnect.getGrantedPermissions();
    return granted.some((permission) =>
      permission.accessType === 'read' && permission.recordType === 'Steps'
    );
  }

  if (Platform.OS === 'ios') {
    return (await safeStorage.getItem(HEALTHKIT_ACCESS_KEY)) === 'true';
  }

  return false;
}

async function requestStepHealthPermissionForPlatform(): Promise<boolean> {
  if (Platform.OS === 'android') {
    const healthConnect = await import('react-native-health-connect');
    const status = await healthConnect.getSdkStatus();
    if (status !== healthConnect.SdkAvailabilityStatus.SDK_AVAILABLE) return false;
    if (!(await healthConnect.initialize())) return false;

    const existing = await healthConnect.getGrantedPermissions();
    if (existing.some((permission) =>
      permission.accessType === 'read' && permission.recordType === 'Steps'
    )) {
      return true;
    }

    await healthConnect.requestPermission([STEP_PERMISSION]);
    const granted = await healthConnect.getGrantedPermissions();
    return granted.some((permission) =>
      permission.accessType === 'read' && permission.recordType === 'Steps'
    );
  }

  if (Platform.OS === 'ios') {
    const healthKit = await import('@kingstinct/react-native-healthkit');
    if (!(await healthKit.isHealthDataAvailableAsync())) return false;
    const requested = await healthKit.requestAuthorization({ toRead: [HEALTHKIT_STEP_TYPE] });
    if (requested) {
      await safeStorage.setItem(HEALTHKIT_ACCESS_KEY, 'true');
    }
    return requested;
  }

  return false;
}

export async function readStepHealthWeek(today = new Date()): Promise<DaySteps[] | null> {
  const week = buildLocalStepWeek(today);
  const todayEnd = new Date(today);

  if (Platform.OS === 'android') {
    const healthConnect = await import('react-native-health-connect');
    const granted = await healthConnect.getGrantedPermissions();
    if (!granted.some((permission) =>
      permission.accessType === 'read' && permission.recordType === 'Steps'
    )) {
      return null;
    }

    const values = await Promise.all(week.map(async (day, index) => {
      const startTime = new Date(`${day.date}T00:00:00`);
      const endTime = index === week.length - 1
        ? todayEnd
        : nextDay(startTime);
      const result = await healthConnect.aggregateRecord({
        recordType: 'Steps',
        timeRangeFilter: {
          operator: 'between',
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
        },
      });
      return Math.max(0, Math.round(result.COUNT_TOTAL ?? 0));
    }));
    return week.map((day, index) => ({ ...day, steps: values[index] }));
  }

  if (Platform.OS === 'ios') {
    const healthKit = await import('@kingstinct/react-native-healthkit');
    if (!(await healthKit.isHealthDataAvailableAsync())) return null;

    const todayStart = startOfDay(today);
    const weekStart = new Date(todayStart);
    weekStart.setDate(weekStart.getDate() - 6);
    const results = await healthKit.queryStatisticsCollectionForQuantity(
      HEALTHKIT_STEP_TYPE,
      ['cumulativeSum'],
      todayStart,
      { day: 1 },
      { filter: { date: { startDate: weekStart, endDate: todayEnd } } }
    );

    const values = new Map(
      results
        .filter((result) => result.startDate)
        .map((result) => [
          dateKey(result.startDate!),
          Math.max(0, Math.round(result.sumQuantity?.quantity ?? 0)),
        ])
    );
    return week.map((day) => ({ ...day, steps: values.get(day.date) ?? 0 }));
  }

  return null;
}
