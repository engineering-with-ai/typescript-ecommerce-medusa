import { logger } from "@medusajs/framework/logger";
import { defineConfig } from "@medusajs/framework/utils";
import { loadConfig, loadSecrets, type ConfigType } from "./src/config";

const CONFIG = loadConfig();
const SECRETS = loadSecrets();

logger.setLogLevel(CONFIG.logLevel);

/**
 * Modules that let a server and a worker share events, workflows, locks and cache.
 * @param redisUrl Any server that speaks the Redis protocol
 * @returns Module list for defineConfig
 */
function sharedModules(
  redisUrl: NonNullable<ConfigType["redisUrl"]>,
): object[] {
  const provider = (name: string): object => ({
    resolve: `@medusajs/medusa/${name}-redis`,
    id: `${name}-redis`,
    is_default: true,
    options: { redisUrl },
  });
  return [
    { resolve: "@medusajs/medusa/event-bus-redis", options: { redisUrl } },
    {
      resolve: "@medusajs/medusa/workflow-engine-redis",
      options: { redis: { redisUrl } },
    },
    {
      resolve: "@medusajs/medusa/locking",
      options: { providers: [provider("locking")] },
    },
    {
      resolve: "@medusajs/medusa/caching",
      options: { providers: [provider("caching")] },
    },
  ];
}

module.exports = defineConfig({
  admin: { disable: CONFIG.workerMode === "worker" },
  projectConfig: {
    databaseUrl: `postgres://postgres:${encodeURIComponent(SECRETS.POSTGRES_PASSWORD)}@${CONFIG.postgresHost}:5432/postgres`,
    databaseDriverOptions: { connection: { ssl: CONFIG.postgresSsl } },
    redisUrl: CONFIG.redisUrl,
    workerMode: CONFIG.workerMode,
    http: {
      storeCors: CONFIG.pagesUrl,
      adminCors: CONFIG.apiUrl,
      authCors: `${CONFIG.pagesUrl},${CONFIG.apiUrl}`,
      jwtSecret: SECRETS.JWT_SECRET,
      cookieSecret: SECRETS.COOKIE_SECRET,
    },
  },
  modules: [
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          {
            resolve: "@medusajs/medusa/file-local",
            id: "local",
            options: { backend_url: `${CONFIG.apiUrl}/static` },
          },
        ],
      },
    },
    ...(CONFIG.redisUrl ? sharedModules(CONFIG.redisUrl) : []),
  ],
});
