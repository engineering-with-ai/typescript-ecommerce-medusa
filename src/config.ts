import * as fs from "fs";
import * as yaml from "yaml";
import { z } from "zod";

const Config = z.object({
  logLevel: z.enum(["error", "warn", "info", "debug"]),
  host: z.string(),
  port: z.number().min(80),
  postgresHost: z.string(),
  postgresPort: z.number(),
  // Reason: without Redis, sessions live in memory and end with the process
  redisUrl: z.string().optional(),
  storeCors: z.string(),
  adminCors: z.string(),
  workerMode: z.enum(["shared", "worker", "server"]),
});

// Reason: no fallbacks. Medusa itself falls back to "supersecret" outside production.
const Secrets = z.object({
  POSTGRES_PASSWORD: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  COOKIE_SECRET: z.string().min(1),
});

const ConfigMap = z.object({ local: Config, beta: Config.required() });

export type ConfigType = z.infer<typeof Config>;
export type SecretsType = z.infer<typeof Secrets>;

/**
 * Loads the cfg.yml section picked by ENV.
 * @returns Config for the current environment ('local' by default)
 * @throws Error if cfg.yml is missing or invalid
 */
export function loadConfig(): ConfigType {
  const config = ConfigMap.parse(yaml.parse(fs.readFileSync("cfg.yml", "utf8")));
  return process.env.ENV === "beta" ? config.beta : config.local;
}

/**
 * Reads the secrets from the environment.
 * @returns All required secrets
 * @throws Error naming each missing secret
 */
export function loadSecrets(): SecretsType {
  return Secrets.parse(process.env);
}
