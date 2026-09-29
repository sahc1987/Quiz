import { asyncHandler, parseIntId } from '../src/utils.js';

describe('parseIntId', () => {
  test.each([
    ['1', 1],
    ['42', 42],
  ])('parses %s', (input, out) => expect(parseIntId(input)).toBe(out));

  test.each(['0', '-3', '1.5', 'abc', '', undefined, '1e3x'])('rejects %p', (input) => {
    expect(parseIntId(input)).toBeNaN();
  });
});

describe('asyncHandler', () => {
  test('passes a rejected promise to next()', async () => {
    const boom = new Error('boom');
    const next = (err) => next.calls.push(err);
    next.calls = [];
    await asyncHandler(async () => {
      throw boom;
    })({}, {}, next);
    expect(next.calls).toEqual([boom]);
  });

  test('does not call next() on success', async () => {
    const next = (err) => next.calls.push(err);
    next.calls = [];
    await asyncHandler(async (_req, res) => res.done())({}, { done: () => 'ok' }, next);
    expect(next.calls).toEqual([]);
  });
});
