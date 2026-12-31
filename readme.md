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

`npm run e2e` buys something in Chromium, Firefox and WebKit, against the running containers.

`npm run e2e` starts its own copy of the shop without any ports, buys something in Chromium, Firefox and WebKit, recreates the containers and looks for the order.

`npm ci && npm run dev` runs Medusa and the pages with reload, and only Postgres in Docker.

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
