import * as Haptics from 'expo-haptics';

/**
 * Central haptics: light taps on selects/toggles, firmer confirms on
 * sends/saves, warning nudges on deletes/errors. All best-effort —
 * failures (and Jest, where the native module is absent) are silent no-ops.
 * Zero visual change by design.
 */
function fire(kind: 'tap' | 'confirm' | 'warn'): void {
  try {
    if (kind === 'tap') {
      void Haptics.selectionAsync().catch(() => {});
    } else if (kind === 'confirm') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
  } catch {
    // ignore — haptics must never break a press handler
  }
}

/** Light tick: selects, toggles, chips, tabs, wheel commits. */
export function tap(): void {
  fire('tap');
}

/** Success thud: sends, saves, pairing requests, assigns. */
export function confirm(): void {
  fire('confirm');
}

/** Warning nudge: deletes, revokes, validation blocks, errors. */
export function warn(): void {
  fire('warn');
}
