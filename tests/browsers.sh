#!/bin/sh
# Starts a throwaway copy of the shop and buys something in three browsers.
# Publishes no ports, so it runs next to anything.
set -eu

export POSTGRES_PASSWORD=e2e JWT_SECRET=e2e COOKIE_SECRET=e2e
# Never with a real key somebody has exported
export STRIPE_API_KEY= STRIPE_WEBHOOK_SECRET=
# Reason: another shop from this template may be testing on the same machine
NAME=$(node -p "require('./package.json').name")
PLAYWRIGHT="mcr.microsoft.com/playwright:v$(node -p "require('@playwright/test/package.json').version")-noble"

compose() {
  docker compose --project-name "$NAME-e2e" --file compose.yml --file compose.e2e.yml "$@"
}

browsers() {
  docker run --rm --ipc=host --network "container:$(compose ps --quiet proxy)" \
    --user "$(id -u):$(id -g)" --env HOME=/tmp --env CI \
    --volume "$PWD:/work" --workdir /work "$PLAYWRIGHT" npx playwright test "$@"
}

clean_up() {
  code=$?
  [ "$code" = 0 ] || compose logs --tail 40 server worker pages
  compose down --volumes
  rm -rf .e2e
  exit "$code"
}
trap clean_up EXIT

compose up --detach --build
compose exec -T server medusa exec ./src/scripts/example-shop.js
compose exec -T server medusa user --email admin@example.com --password e2e-password
browsers --project chromium --project firefox --project webkit --project before-restart

# The proxy stays: the browsers live in its network
compose up --detach --force-recreate postgres valkey migrate server worker pages
browsers --project after-restart
