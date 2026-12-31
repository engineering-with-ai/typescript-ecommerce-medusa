import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";
import { GenericContainer, type StartedTestContainer } from "testcontainers";

declare global {
  var POSTGRES: StartedPostgreSqlContainer;
  var VALKEY: StartedTestContainer;
}

/** Starts one Postgres and one Valkey for the whole run. */
export default async function startContainers(): Promise<void> {
  [globalThis.POSTGRES, globalThis.VALKEY] = await Promise.all([
    new PostgreSqlContainer("postgres:17").start(),
    new GenericContainer("valkey/valkey:8-alpine")
      .withExposedPorts(6379)
      .start(),
  ]);
  Object.assign(process.env, {
    // Reason: medusaIntegrationTestRunner reads exactly these names
    DB_HOST: globalThis.POSTGRES.getHost(),
    DB_PORT: String(globalThis.POSTGRES.getPort()),
    DB_USERNAME: globalThis.POSTGRES.getUsername(),
    DB_PASSWORD: globalThis.POSTGRES.getPassword(),
    POSTGRES_PASSWORD: globalThis.POSTGRES.getPassword(),
    JWT_SECRET: "test-jwt",
    COOKIE_SECRET: "test-cookie",
    // For tests that need what production has, not Medusa's in-memory stand-ins
    TEST_REDIS_URL: `redis://${globalThis.VALKEY.getHost()}:${globalThis.VALKEY.getFirstMappedPort()}`,
  });
}
