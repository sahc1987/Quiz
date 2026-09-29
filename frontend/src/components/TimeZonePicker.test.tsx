import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TimeZonePicker from './TimeZonePicker';

const NOW = new Date('2026-01-15T12:00:00Z'); // winter: New York is GMT-5, no DST anywhere north

/** Controlled wrapper that records every change. */
function Harness({ initial = '', onChange = jest.fn() }: { initial?: string; onChange?: (z: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="tz">Zone</label>
      <TimeZonePicker
        id="tz"
        value={value}
        now={NOW}
        onChange={(z) => {
          setValue(z);
          onChange(z);
        }}
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

const input = () => screen.getByRole('combobox', { name: 'Zone' });
const options = () => within(screen.getByRole('listbox')).getAllByRole('option');
const optionNames = () => options().map((o) => o.textContent ?? '');

test('shows the current choice while closed', () => {
  render(<Harness initial="Asia/Tokyo" />);
  expect(input()).toHaveValue('Asia/Tokyo (GMT+9)');
  expect(input()).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

test('"not set" is shown when no zone is chosen', () => {
  render(<Harness />);
  expect(input()).toHaveValue("Not set — each viewer's local time");
});

test('searching by city narrows the list and picking one selects it', async () => {
  const onChange = jest.fn();
  const user = userEvent.setup();
  render(<Harness onChange={onChange} />);
  await user.click(input());
  expect(input()).toHaveAttribute('aria-expanded', 'true');
  expect(input()).toHaveValue(''); // cleared for typing

  await user.type(input(), 'mexico');
  expect(optionNames().some((n) => n.includes('America/Mexico City'))).toBe(true);
  expect(optionNames().every((n) => n.toLowerCase().includes('mexico'))).toBe(true);

  await user.click(screen.getByRole('option', { name: /Mexico City/ }));
  expect(onChange).toHaveBeenCalledWith('America/Mexico_City');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(input()).toHaveValue('America/Mexico City (GMT-6)');
});

test('each result shows its current local time and offset', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.type(input(), 'tokyo');
  const [tokyo] = options();
  expect(tokyo).toHaveTextContent('Asia/Tokyo');
  expect(tokyo).toHaveTextContent('9:00 PM'); // 12:00 UTC + 9
  expect(tokyo).toHaveTextContent('GMT+9');
});

test.each([
  ['+9', 'Asia/Tokyo'],
  ['gmt-5', 'America/New_York'],
  ['utc-5', 'America/New_York'],
  ['new york', 'America/New_York'],
  ['new_york', 'America/New_York'],
  ['europe madrid', 'Europe/Madrid'],
  ['utc', 'UTC'],
])('"%s" finds %s', async (query, zone) => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.type(input(), query);
  expect(optionNames().some((n) => n.includes(zone.replace(/_/g, ' ')))).toBe(true);
});

test('keyboard: arrows move, Enter picks without submitting a form', async () => {
  const onSubmit = jest.fn((e: Event) => e.preventDefault());
  const user = userEvent.setup();
  render(
    <form onSubmit={(e) => onSubmit(e.nativeEvent)}>
      <Harness />
    </form>,
  );
  await user.type(input(), 'europe');
  await user.keyboard('{ArrowDown}');
  const second = options()[1];
  expect(second).toHaveClass('bg-brand-50');
  expect(input()).toHaveAttribute('aria-activedescendant', second.id);
  const secondText = second.textContent ?? '';
  await user.keyboard('{Enter}');
  expect(onSubmit).not.toHaveBeenCalled();
  const picked = screen.getByTestId('value').textContent ?? '';
  expect(picked).toMatch(/^Europe\//);
  expect(secondText).toContain(picked.replace(/_/g, ' '));
});

test('Escape closes without changing the choice', async () => {
  const onChange = jest.fn();
  const user = userEvent.setup();
  render(<Harness initial="Asia/Tokyo" onChange={onChange} />);
  await user.type(input(), 'paris');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(onChange).not.toHaveBeenCalled();
  expect(input()).toHaveValue('Asia/Tokyo (GMT+9)');
});

test('opening starts on the current choice, so Enter keeps it', async () => {
  const onChange = jest.fn();
  const user = userEvent.setup();
  render(<Harness initial="Asia/Tokyo" onChange={onChange} />);
  await user.click(input());
  expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Asia/Tokyo');
  await user.keyboard('{Enter}');
  expect(onChange).toHaveBeenCalledWith('Asia/Tokyo');
});

test('"not set" can be chosen to clear the zone', async () => {
  const onChange = jest.fn();
  const user = userEvent.setup();
  render(<Harness initial="Asia/Tokyo" onChange={onChange} />);
  await user.type(input(), 'not set');
  await user.click(screen.getByRole('option', { name: /Not set/ }));
  expect(onChange).toHaveBeenCalledWith('');
});

test('tells you when nothing matches or when the list is long', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(input());
  expect(screen.getByText(/Showing 60 of \d+ — keep typing/)).toBeInTheDocument();
  await user.type(input(), 'atlantis');
  expect(screen.queryAllByRole('option')).toHaveLength(0);
  expect(screen.getByText(/No time zone matches “atlantis”/)).toBeInTheDocument();
});

test('clicking away closes the list', async () => {
  const user = userEvent.setup();
  render(
    <>
      <Harness />
      <button>elsewhere</button>
    </>,
  );
  await user.click(input());
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'elsewhere' }));
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});
