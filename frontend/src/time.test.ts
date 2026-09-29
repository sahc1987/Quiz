import {
  addDays,
  addMonths,
  allTimeZones,
  browserTimeZone,
  dayInZone,
  dayKey,
  formatDateTime,
  formatDay,
  formatRelative,
  fromZonedInput,
  toZonedInput,
  weekdayOf,
  zoneOffsetLabel,
} from './time';

describe('calendar days', () => {
  test('dayInZone picks the calendar day in that zone', () => {
    const instant = '2026-09-29T02:30:00Z'; // 8:30 PM on the 28th in Mexico City, 11:30 AM on the 29th in Tokyo
    expect(dayInZone(instant, 'America/Mexico_City')).toEqual({ y: 2026, m: 8, d: 28 });
    expect(dayInZone(instant, 'Asia/Tokyo')).toEqual({ y: 2026, m: 8, d: 29 });
    expect(dayInZone(instant, 'UTC')).toEqual({ y: 2026, m: 8, d: 29 });
  });

  test('addDays and addMonths roll over months and years', () => {
    expect(addDays({ y: 2026, m: 11, d: 31 }, 1)).toEqual({ y: 2027, m: 0, d: 1 });
    expect(addDays({ y: 2024, m: 2, d: 1 }, -1)).toEqual({ y: 2024, m: 1, d: 29 }); // leap year
    expect(addMonths({ y: 2026, m: 0, d: 31 }, 1)).toEqual({ y: 2026, m: 1, d: 1 });
    expect(addMonths({ y: 2026, m: 0, d: 1 }, -1)).toEqual({ y: 2025, m: 11, d: 1 });
  });

  test('weekdayOf, dayKey and formatDay', () => {
    expect(weekdayOf({ y: 2026, m: 8, d: 28 })).toBe(1); // Monday
    expect(dayKey({ y: 2026, m: 8, d: 28 })).toBe('2026-8-28');
    expect(formatDay({ y: 2026, m: 8, d: 28 }, { weekday: 'long', month: 'long', day: 'numeric' })).toBe(
      'Monday, September 28',
    );
  });
});

describe('datetime-local conversion', () => {
  test('round-trips a wall time in a zone', () => {
    const iso = fromZonedInput('2026-10-02T17:00', 'America/Mexico_City');
    expect(iso).toBe('2026-10-02T23:00:00.000Z');
    expect(toZonedInput(iso, 'America/Mexico_City')).toBe('2026-10-02T17:00');
    expect(toZonedInput(iso, 'Asia/Tokyo')).toBe('2026-10-03T08:00');
  });

  test('handles daylight saving on both sides of the change', () => {
    // New York moves from UTC-5 to UTC-4 on 2026-03-08 at 02:00
    expect(fromZonedInput('2026-03-07T12:00', 'America/New_York')).toBe('2026-03-07T17:00:00.000Z');
    expect(fromZonedInput('2026-03-09T12:00', 'America/New_York')).toBe('2026-03-09T16:00:00.000Z');
  });

  test('empty or malformed input', () => {
    expect(fromZonedInput('', 'UTC')).toBeNull();
    expect(fromZonedInput('tomorrow', 'UTC')).toBeNull();
    expect(toZonedInput(null, 'UTC')).toBe('');
    expect(toZonedInput(undefined, 'UTC')).toBe('');
  });
});

describe('formatting', () => {
  test('formatDateTime uses the given zone', () => {
    const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
    expect(formatDateTime('2026-09-29T02:30:00Z', 'America/Mexico_City', opts)).toBe('8:30 PM');
    expect(formatDateTime('2026-09-29T02:30:00Z', 'Asia/Tokyo', opts)).toBe('11:30 AM');
  });

  test('formatRelative', () => {
    const now = Date.parse('2026-09-28T12:00:00Z');
    expect(formatRelative('2026-09-28T11:59:40Z', 'UTC', now)).toBe('just now');
    expect(formatRelative('2026-09-28T11:55:00Z', 'UTC', now)).toBe('5 min. ago');
    expect(formatRelative('2026-09-28T09:00:00Z', 'UTC', now)).toBe('3 hr. ago');
    expect(formatRelative('2026-09-26T12:00:00Z', 'UTC', now)).toBe('2 days ago');
    expect(formatRelative('2026-08-01T12:00:00Z', 'UTC', now)).toBe('Aug 1, 2026');
  });

  test('zoneOffsetLabel', () => {
    const at = new Date('2026-01-15T12:00:00Z');
    expect(zoneOffsetLabel('Asia/Tokyo', at)).toBe('GMT+9');
    expect(zoneOffsetLabel('America/New_York', at)).toBe('GMT-5');
    expect(zoneOffsetLabel('UTC', at)).toMatch(/^GMT(\+0)?$/); // Node says GMT+0, browsers GMT
  });

  test('zone lists', () => {
    const zones = allTimeZones();
    expect(zones).toContain('UTC');
    expect(zones).toContain('America/Mexico_City');
    expect(browserTimeZone()).toBe('UTC'); // jest.config sets TZ=UTC
  });
});
