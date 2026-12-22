import type { Config } from 'jest';

const config: Config = {
  displayName: 'flux-ui',
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
  testEnvironment: 'jsdom',
  // the framework's sources, so the tests need no build of it
  moduleNameMapper: {
    '^@microphi/flux$': '<rootDir>/../flux/src/index.ts',
  },
  coverageDirectory: '<rootDir>/../../coverage/flux-ui',
  coverageReporters: ['json', 'lcov', 'text-summary', 'html'],
  collectCoverageFrom: ['**/src/**/!(*.spec).ts', '!**/index.ts'],
};

export default config;
