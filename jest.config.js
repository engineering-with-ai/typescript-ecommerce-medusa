const TRANSFORM = {
  "^.+\\.[jt]s$": ["@swc/jest", { jsc: { parser: { syntax: "typescript", decorators: true } } }],
};
const COMMON = {
  transform: TRANSFORM,
  testEnvironment: "node",
  modulePathIgnorePatterns: ["<rootDir>/.medusa/"],
};

module.exports = {
  projects: [
    { ...COMMON, displayName: "unit", testMatch: ["<rootDir>/src/**/*.test.ts"] },
    {
      ...COMMON,
      displayName: "integration",
      testMatch: ["<rootDir>/tests/*.test.ts"],
      globalSetup: "<rootDir>/tests/fixtures/start-containers.ts",
      globalTeardown: "<rootDir>/tests/fixtures/stop-containers.ts",
    },
  ],
};
