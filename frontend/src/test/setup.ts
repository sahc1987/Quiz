import '@testing-library/jest-dom';

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});
