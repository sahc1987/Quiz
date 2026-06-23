/**
 * Wraps an async Express 4 route handler so that any unhandled rejection is
 * forwarded to Express error-handling middleware via next(err).
 *
 * Express 4 does NOT automatically catch async errors — without this wrapper,
 * a DB timeout or unexpected throw causes an unhandled rejection that crashes
 * Node 15+ processes. Express 5 handles this natively, but this project uses 4.
 */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Parse a positive integer from a route param string.
 * Returns NaN if the value is not a valid positive integer.
 */
export function parseIntId(param) {
  const n = Number(param);
  return Number.isInteger(n) && n > 0 ? n : NaN;
}
