import * as fs from "fs";
import { loadStripeSecrets, parseConfig } from "./config";

const CFG = fs.readFileSync("cfg.yml", "utf8");

test("a block can build on another one and change a single value", () => {
  const server = parseConfig(CFG, "beta");
  const worker = parseConfig(CFG, "beta-worker");

  expect(worker).toEqual({ ...server, workerMode: "worker" });
});

test("pages and API without a shared domain stop the start and say why", () => {
  const split = CFG.replace(
    "https://api.shop.localhost",
    "https://api.elsewhere.example",
  );

  expect(() => parseConfig(split, "beta")).toThrow(
    /apiUrl must be under shop.localhost: sign-in/,
  );
});

test("plain http outside localhost stops the start", () => {
  const insecure = CFG.replace(
    "https://www.shop.localhost",
    "http://www.shop.localhost",
  );

  expect(() => parseConfig(insecure, "beta")).toThrow(
    /pagesUrl must use https/,
  );
});

test("an ENV without a block is an error, not a silent fallback", () => {
  expect(() => parseConfig(CFG, "bta")).toThrow(/no "bta" block/);
});

test("Stripe is off as delivered, and half a setup stops the start", () => {
  process.env.STRIPE_API_KEY = "sk_test_example";
  process.env.STRIPE_WEBHOOK_SECRET = "";

  expect(parseConfig(CFG, "beta").stripePublishableKey).toBeUndefined();
  expect(() => loadStripeSecrets()).toThrow(/STRIPE_WEBHOOK_SECRET/);
});

test("real money without redisUrl stops the start, a test key is fine", () => {
  const withKey = (key: string): string =>
    CFG.replace("local:", `local:\n  stripePublishableKey: ${key}`);

  expect(parseConfig(withKey("pk_test_x"), "local").redisUrl).toBeUndefined();
  expect(() => parseConfig(withKey("pk_live_x"), "local")).toThrow(
    /redisUrl is needed.*medusa#17161/,
  );
});
