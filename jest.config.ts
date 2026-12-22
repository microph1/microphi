import { Config } from 'jest';

const jestConfig: Config = {
  testEnvironment: 'node',
  projects: [
    'packages/flux',
    'packages/flux-ui',
    'packages/ngx-shortcuts',
  ],
  transform: {
    '^.+.tsx?$': ['ts-jest',{}],
  },
};

export default jestConfig;
