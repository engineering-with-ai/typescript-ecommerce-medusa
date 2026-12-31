# [typescript-ecommerce-medusa] 🛒
![](https://img.shields.io/gitlab/pipeline-status/engineering-with-ai/typescript-ecommerce-medusa?branch=main&logo=gitlab)
![](https://gitlab.com/engineering-with-ai/typescript-ecommerce-medusa/badges/main/coverage.svg)
![](https://img.shields.io/badge/5.8.3-gray?logo=typescript)
![](https://img.shields.io/badge/24-gray?logo=nodedotjs)
![](https://img.shields.io/badge/2.25.8-gray?logo=medusa)
![](https://img.shields.io/badge/7.18.5-gray?logo=reactrouter)

A web shop: Medusa for products, carts and orders, React Router for server-rendered pages.

## Start

```bash
cp template-secrets.env secrets.env   # then fill it in
npm run preview                       # everything in Docker, as in production
```

Pages: https://www.shop.localhost, admin: https://api.shop.localhost/app. Your browser warns about the local certificate. Use Chrome or Firefox: Safari keeps nobody signed in under `.localhost`, only under a real domain.

```bash
docker compose --env-file secrets.env exec server medusa exec ./src/scripts/example-shop.js   # example products
docker compose --env-file secrets.env exec server medusa user -e you@example.com -p a-password # admin account
```

`npm run e2e` starts its own copy of the shop without any ports, buys something in Chromium, Firefox and WebKit, recreates the containers and looks for the order.

`npm ci && npm run dev` runs Medusa and the pages with reload, and only Postgres in Docker.

## Stripe

Off until you want it. Without it, orders come in through Medusa's manual payment, and nothing contacts Stripe.

1. `stripePublishableKey: pk_...` in `cfg.yml`
2. `STRIPE_API_KEY` and `STRIPE_WEBHOOK_SECRET` in `secrets.env`. The start stops if one is missing
3. In Stripe, a webhook to `https://api.<your domain>/hooks/payment/stripe_stripe` with `payment_intent.succeeded`, `payment_intent.amount_capturable_updated`, `payment_intent.payment_failed` and `payment_intent.partially_funded`
4. In the admin, add Stripe to the region. **Take the manual payment out**, or customers can still order without paying

An order counts as paid when Stripe says so: in a signed message, or when Medusa asks Stripe as the customer comes back. The webhook answers 200 to everything and checks the signature a moment later, so look for a forged one in the worker's log.

**The webhook isn't optional.** Stripe has the money before Medusa makes the order. If somebody else got the last one meanwhile, only Stripe's message makes Medusa pay it back. Without it, a customer can pay and get neither.

A live key also needs `redisUrl`, or the start stops: in memory, Medusa can break off such a refund halfway ([medusajs/medusa#17161](https://github.com/medusajs/medusa/issues/17161)).

Stripe is a paid service, the only one here. Its key is all that ties the shop to it.

## Search engines

- A page goes into one of the two layouts in `src/pages/routes.ts`. Public ones are in `sitemap.xml` and may be cached, private ones are `noindex` and never cached
- A new public page describes itself with `describePage` in its `meta`
- `about` shows how a page exists in two languages
- Replace `public/share.png`, the picture for shared links
- A CDN may keep a public page for a minute, so a changed price can show up a minute late there. Without a CDN it's there on the next request. The cart always asks Medusa

## Sign-in needs three things

Customers sign in with a cookie. It only lasts when

1. pages and API share a domain you own, like `www.example.com` and `api.example.com`. Two addresses from a hosting provider, like `a.host.app` and `b.host.app`, don't count
2. both use HTTPS
3. the proxy sends `X-Forwarded-Proto: https`. Caddy does

The start checks 1 and 2 against `domain` in `cfg.yml`, but can't tell a hosting provider's domain from yours.

## Good to know

- **React Router stays on 7.18.5.** Medusa's admin needs exactly this version, so it moves when Medusa does
- **Everything is open source.** `npm run licenses` fails on any package that isn't. Update every `@medusajs/*` together, to the same exact version, and only if that check still passes
- **Medusa's enterprise packages** (`rbac`, `auth-oidc`, `audit`) need a contract, so `stubs/not-installed` takes their place
- **Telemetry is off.** Medusa's own switch is `MEDUSA_DISABLE_TELEMETRY`, set in the npm scripts and the Dockerfile
- **Your data** is in the Docker volumes `database`, `sessions`, `uploads` and `certificates`. `docker compose down` keeps them, `down -v` deletes them
