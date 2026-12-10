import type { Config } from 'jest';
import { pathsToModuleNameMapper } from 'ts-jest';
const { compilerOptions } = require('../../tsconfig.json');

const moduleNameMapper = {
  // examples/ import the package by name, as an app would: the sources under test
  '^@microphi/flux$': '<rootDir>/src/index.ts',
  ...pathsToModuleNameMapper(compilerOptions.paths, {prefix: '<rootDir>/../../'}),
};

const config: Config = {
  displayName: 'flux',
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        // ts-jest configuration goes here
        tsconfig: '<rootDir>/tsconfig.spec.json',
      },
    ],
    '\\.js$': ['babel-jest', {rootMode: 'upward'}],
    // [...]
  },
  testEnvironment: 'jsdom',
  moduleNameMapper,
  coverageDirectory: '<rootDir>/../../coverage/flux',
  coverageReporters: ['json','lcov', 'text-summary', 'html'],
  collectCoverageFrom: [
    '**/src/**/!(*.spec).ts',
    '!**/*.experiment.ts',
    '!**/index.ts',
  ],
  coverageThreshold: {
    global: {
      statements: 60,
      branches: 50,
      lines: 63,
      functions: 60,
    }
  },
};


export default config;
