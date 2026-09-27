/** Local-calendar YYYY-MM-DD key. Never use toISOString() for day keys —
 *  it returns the UTC date, which is off by one around midnight for
 *  non-UTC timezones (logs land on the wrong day and "disappear"). */
export const toLocalDateKey = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Shift a YYYY-MM-DD key by whole days using local calendar math. */
export const shiftDateKey = (key: string, deltaDays: number): string => {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
};
