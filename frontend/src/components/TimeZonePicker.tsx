import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { allTimeZones, formatDateTime, zoneOffsetLabel } from '../time';
import { SearchIcon } from './icons';

const MAX_RESULTS = 60;
const NOT_SET_LABEL = "Not set — each viewer's local time";

export interface ZoneEntry {
  value: string; // '' = not set
  name: string; // "America/Mexico City"
  offset: string; // "GMT-6"
  haystack: string; // lower-cased text the search matches against
}

const pretty = (z: string) => z.replace(/_/g, ' ');

/** Search text for a zone: its name, city, and offset written a few ways. */
function buildEntry(value: string, at: Date): ZoneEntry {
  const offset = zoneOffsetLabel(value, at);
  const sign = offset.replace(/^GMT/, ''); // "+9", "-6", "" for UTC
  const haystack = [pretty(value), value, offset, `UTC${sign}`, sign, sign ? '' : 'utc gmt +0 zulu']
    .join(' ')
    .toLowerCase();
  return { value, name: pretty(value), offset, haystack };
}

/** Every word of the query must appear somewhere; "+9" and "gmt-6" work too. */
export function matchZones(entries: ZoneEntry[], query: string): ZoneEntry[] {
  const words = query.toLowerCase().replace(/_/g, ' ').split(/[\s/,]+/).filter(Boolean);
  if (words.length === 0) return entries;
  return entries.filter((e) => words.every((w) => e.haystack.includes(w)));
}

/**
 * Searchable time zone picker (ARIA combobox). Type a city, region or offset,
 * then pick with the mouse or ↑/↓ + Enter. `value` '' means "not set".
 */
export default function TimeZonePicker({
  id,
  value,
  onChange,
  now = new Date(),
}: {
  id: string;
  value: string;
  onChange: (zone: string) => void;
  now?: Date;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  // Offsets depend on the date (DST), so rebuild when the clock moves.
  const minute = Math.floor(now.getTime() / 60_000);
  const entries = useMemo(
    () => allTimeZones().map((z) => buildEntry(z, new Date(minute * 60_000))),
    [minute],
  );
  const matches = useMemo(() => {
    let found = matchZones(entries, query);
    // With no query, list the current choice first so it's visible (and Enter keeps it).
    if (!query && value) {
      const current = found.find((e) => e.value === value);
      if (current) found = [current, ...found.filter((e) => e !== current)];
    }
    // "Not set" is offered when there's no query (or it's being searched for).
    const notSet = !query || 'not set local viewer'.includes(query.toLowerCase().trim());
    return notSet ? [null, ...found] : found;
  }, [entries, query, value]);
  const shown = matches.slice(0, MAX_RESULTS);

  const selected = value ? entries.find((e) => e.value === value) : null;
  const displayValue = selected ? `${selected.name} (${selected.offset})` : NOT_SET_LABEL;

  // Keep the highlighted option in view while arrowing through the list.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open]);

  function openList() {
    if (open) return;
    setQuery('');
    // Start on the current choice (listed right after "Not set") so Enter keeps it.
    setActive(value ? 1 : 0);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setQuery('');
  }

  function choose(entry: ZoneEntry | null) {
    onChange(entry?.value ?? '');
    close();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => Math.min(Math.max(i + step, 0), shown.length - 1));
    } else if (e.key === 'Enter') {
      if (!open) return;
      e.preventDefault(); // don't submit the settings form
      if (shown.length) choose(shown[active] ?? null);
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        close();
      }
    }
  }

  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <div className="relative">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && shown.length ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          className="input !pl-10"
          placeholder={open ? `Search: ${displayValue}` : undefined}
          value={open ? query : displayValue}
          onFocus={openList}
          onClick={openList}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={close}
        />
      </div>

      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          <ul ref={listRef} id={listId} role="listbox" aria-label="Time zones" className="max-h-72 overflow-y-auto py-1">
            {shown.map((entry, i) => {
              const isSelected = (entry?.value ?? '') === value;
              return (
                <li
                  key={entry?.value ?? '__not_set'}
                  id={optionId(i)}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  // mousedown (not click) so the input's blur doesn't close the list first
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(entry);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex cursor-pointer items-center gap-3 px-3.5 py-2 text-sm ${
                    i === active ? 'bg-brand-50' : ''
                  }`}
                >
                  <span className={`w-4 shrink-0 text-brand-600 ${isSelected ? '' : 'invisible'}`}>✓</span>
                  {entry ? (
                    <>
                      <span className="min-w-0 flex-1 truncate text-slate-700">{entry.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {formatDateTime(now, entry.value, { hour: 'numeric', minute: '2-digit' })}
                      </span>
                      <span className="w-16 shrink-0 text-right text-xs text-slate-400">{entry.offset}</span>
                    </>
                  ) : (
                    <span className="flex-1 italic text-slate-500">{NOT_SET_LABEL}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="border-t border-slate-100 px-3.5 py-2 text-[11px] text-slate-400" aria-live="polite">
            {matches.length === 0
              ? `No time zone matches “${query}”. Try a city, a region or an offset like +9.`
              : matches.length > MAX_RESULTS
                ? `Showing ${MAX_RESULTS} of ${matches.length} — keep typing to narrow it down.`
                : `${matches.length} result${matches.length === 1 ? '' : 's'} · ↑↓ to move, Enter to pick`}
          </p>
        </div>
      )}
    </div>
  );
}
