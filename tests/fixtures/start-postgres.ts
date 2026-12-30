import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from "@testcontainers/postgresql";

declare global {
  var POSTGRES: StartedPostgreSqlContainer;
}

/** Starts one Postgres for the whole run and hands it to Medusa's test runner. */
export default async function startPostgres(): Promise<void> {
  globalThis.POSTGRES = await new PostgreSqlContainer("postgres:17").start();
  Object.assign(process.env, {
    // Reason: medusaIntegrationTestRunner reads exactly these names
    DB_HOST: globalThis.POSTGRES.getHost(),
    DB_PORT: String(globalThis.POSTGRES.getPort()),
    DB_USERNAME: globalThis.POSTGRES.getUsername(),
    DB_PASSWORD: globalThis.POSTGRES.getPassword(),
    POSTGRES_PASSWORD: globalThis.POSTGRES.getPassword(),
    JWT_SECRET: "test-jwt",
    COOKIE_SECRET: "test-cookie",
  });
}
