import { defineConfig } from "@medusajs/framework/utils";
import { loadConfig, loadSecrets } from "./src/config";

const CONFIG = loadConfig();
const SECRETS = loadSecrets();

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: `postgres://postgres:${encodeURIComponent(SECRETS.POSTGRES_PASSWORD)}@${CONFIG.postgresHost}:${CONFIG.postgresPort}/postgres`,
    redisUrl: CONFIG.redisUrl,
    workerMode: CONFIG.workerMode,
    http: {
      storeCors: CONFIG.storeCors,
      adminCors: CONFIG.adminCors,
      authCors: `${CONFIG.storeCors},${CONFIG.adminCors}`,
      jwtSecret: SECRETS.JWT_SECRET,
      cookieSecret: SECRETS.COOKIE_SECRET,
    },
  },
});
