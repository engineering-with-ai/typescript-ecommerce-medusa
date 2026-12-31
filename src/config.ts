import * as fs from "fs";
import * as yaml from "yaml";
import { z } from "zod";

const Config = z
  .object({
    logLevel: z.enum(["error", "warn", "info", "debug"]),
    workerMode: z.enum(["shared", "worker", "server"]),
    /** The domain you own. Pages and API both live under it. */
    domain: z.string(),
    pagesUrl: z.url(),
    apiUrl: z.url(),
    /** How the pages server reaches Medusa without leaving the network. */
    internalApiUrl: z.url(),
    postgresHost: z.string(),
    /** Off only when the database is on this machine or in the same Docker network. */
    postgresSsl: z.boolean(),
    /** Without it, sessions and events live in memory and end with the process. */
    redisUrl: z.string().optional(),
    /** Switches Stripe on. Public, every visitor of the checkout sees it. */
    stripePublishableKey: z.string().startsWith("pk_").optional(),
  })
  .superRefine((config, ctx) => {
    for (const key of ["pagesUrl", "apiUrl"] as const) {
      const { hostname, protocol } = new URL(config[key]);
      // Reason: browsers drop the session cookie between unrelated sites, so sign-in
      // would answer "ok" and forget the customer on the next request
      if (
        hostname !== config.domain &&
        !hostname.endsWith(`.${config.domain}`)
      ) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must be under ${config.domain}: sign-in only lasts when pages and API share a domain you own`,
        });
      }
      if (protocol !== "https:" && hostname !== "localhost") {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must use https: the session cookie needs it`,
        });
      }
    }
    // Reason: in memory, Medusa can break off a rollback halfway on a busy machine
    if (
      config.stripePublishableKey?.startsWith("pk_live_") === true &&
      config.redisUrl === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["redisUrl"],
        message:
          "redisUrl is needed with a live Stripe key: without it a customer can pay and get neither goods nor refund, see medusajs/medusa#17161",
      });
    }
  });

// Reason: no fallbacks. Medusa itself falls back to "supersecret" outside production.
const Secrets = z.object({
  POSTGRES_PASSWORD: z.string().min(1),
  JWT_SECRET: z.string().min(1),
  COOKIE_SECRET: z.string().min(1),
});

const StripeSecrets = z.object({
  STRIPE_API_KEY: z.string().min(1),
  STRIPE_WEBHOOK_SECRET: z.string().min(1),
});

export type ConfigType = z.infer<typeof Config>;
export type SecretsType = z.infer<typeof Secrets>;
export type StripeSecretsType = z.infer<typeof StripeSecrets>;

/**
 * Picks and checks one block of cfg.yml.
 * @param text Content of cfg.yml
 * @param environment Name of the block
 * @returns Checked config
 * @throws Error if the block is missing or wrong
 */
export function parseConfig(text: string, environment: string): ConfigType {
  const blocks = z
    .record(z.string(), z.unknown())
    .parse(yaml.parse(text, { merge: true }));
  if (!(environment in blocks))
    throw new Error(`cfg.yml has no "${environment}" block, check ENV`);
  return Config.parse(blocks[environment]);
}

/**
 * Loads the cfg.yml block named by ENV.
 * @returns Config for the current environment ('local' by default)
 */
export function loadConfig(): ConfigType {
  return parseConfig(
    fs.readFileSync("cfg.yml", "utf8"),
    process.env.ENV ?? "local",
  );
}

/**
 * Reads the secrets from the environment.
 * @returns All required secrets
 * @throws Error naming each missing secret
 */
export function loadSecrets(): SecretsType {
  return Secrets.parse(process.env);
}

/**
 * Reads Stripe's secrets. Only call it when stripePublishableKey is set.
 * @returns Both secrets
 * @throws Error naming each missing secret
 */
export function loadStripeSecrets(): StripeSecretsType {
  return StripeSecrets.parse(process.env);
}
