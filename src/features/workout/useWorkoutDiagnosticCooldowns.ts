import { useCallback, useEffect, useRef, useState } from 'react';
import { safeStorage } from '../../storage/storageAdapter';
import {
  addDiagnosticCooldown,
  isDiagnosticCoolingDown,
  normalizeDiagnosticCooldowns,
  type DiagnosticCooldownMap,
  type WorkoutDiagnosticType,
} from './workoutDiagnostics';

const STORAGE_KEY_PREFIX = 'reploop_workout_diagnostic_cooldowns_v1';

export function useWorkoutDiagnosticCooldowns(userId: string) {
  const storageKey = `${STORAGE_KEY_PREFIX}:${userId}`;
  const [cooldowns, setCooldowns] = useState<DiagnosticCooldownMap>({});
  const cooldownsRef = useRef(cooldowns);
  const currentStorageKey = useRef(storageKey);

  useEffect(() => {
    let active = true;
    if (currentStorageKey.current !== storageKey) {
      currentStorageKey.current = storageKey;
      cooldownsRef.current = {};
      setCooldowns({});
    }
    void safeStorage.getItem(storageKey).then((raw) => {
      if (!active || !raw) return;
      try {
        const stored = normalizeDiagnosticCooldowns(JSON.parse(raw));
        if (Object.keys(stored).length === 0) return;
        const merged = { ...stored, ...cooldownsRef.current };
        cooldownsRef.current = merged;
        setCooldowns(merged);
      } catch (error) {
        console.warn('Unable to parse workout diagnostic cooldowns.', error);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const isCoolingDown = useCallback(
    (type: WorkoutDiagnosticType, scopeId: string) =>
      isDiagnosticCoolingDown(cooldowns, type, scopeId),
    [cooldowns],
  );

  const suppress = useCallback(
    (type: WorkoutDiagnosticType, scopeId: string) => {
      const next = addDiagnosticCooldown(cooldownsRef.current, type, scopeId);
      cooldownsRef.current = next;
      setCooldowns(next);
      void safeStorage.setItem(storageKey, JSON.stringify(next));
    },
    [storageKey],
  );

  return { isCoolingDown, suppress };
}
