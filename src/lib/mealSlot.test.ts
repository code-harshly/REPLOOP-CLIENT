import { defaultMealSlot, defaultMealSlotForHour } from './mealSlot';

describe('defaultMealSlotForHour', () => {
  it.each([
    [4, 'breakfast'],
    [8, 'breakfast'],
    [11, 'breakfast'],
    [12, 'lunch'],
    [15, 'lunch'],
    [17, 'lunch'],
    [18, 'dinner'],
    [22, 'dinner'],
    [0, 'dinner'],
    [3, 'dinner'],
  ] as const)('hour %i → %s', (hour, expected) => {
    expect(defaultMealSlotForHour(hour)).toBe(expected);
  });
});

describe('defaultMealSlot', () => {
  it.each([
    [new Date(2026, 8, 29, 3, 59), 'dinner'],
    [new Date(2026, 8, 29, 4, 0), 'breakfast'],
    [new Date(2026, 8, 29, 11, 59), 'breakfast'],
    [new Date(2026, 8, 29, 12, 0), 'lunch'],
    [new Date(2026, 8, 29, 17, 59), 'lunch'],
    [new Date(2026, 8, 29, 18, 0), 'dinner'],
    [new Date(2026, 8, 29, 23, 30), 'dinner'],
  ] as const)('%s → %s', (now, expected) => {
    expect(defaultMealSlot(now)).toBe(expected);
  });
});
