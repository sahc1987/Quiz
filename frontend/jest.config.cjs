// Dates in tests are deterministic: the browser zone is UTC unless a test
// passes an explicit zone. Workers inherit this before they start.
process.env.TZ = 'UTC';

module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  moduleNameMapper: {
    '\.(css)$': '<rootDir>/src/test/styleStub.cjs',
  },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/test/**', '!src/main.tsx', '!src/vite-env.d.ts'],
};
