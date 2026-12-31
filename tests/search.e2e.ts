import { expect, test, type Page } from "@playwright/test";
import { changePrice } from "./fixtures/admin";
import { signUp } from "./fixtures/customer";

// What src/scripts/example-shop.ts creates: more than fits on one page
const EXAMPLE_PRODUCTS = 14;
const PUBLIC_PAGES = [
  "/",
  "/?page=2",
  "/about",
  "/de/about",
  "/products/example-product",
  "/products/example-by-the-metre",
  "/products/example-sold-out",
];
const PRIVATE_PAGES = ["/cart", "/checkout", "/checkout/payment", "/account"];

// Everything here is read from the server's answer, a search engine may not run scripts
test.use({ javaScriptEnabled: false });

const attribute = async (
  page: Page,
  selector: string,
  name = "content",
): Promise<string> =>
  (await page.locator(selector).getAttribute(name, { timeout: 2000 })) ?? "";

/**
 * Reads what a product page tells search engines about its price and stock.
 * @param page Browser page showing a product
 * @returns The first schema.org offer
 */
const offerOf = async (page: Page): Promise<unknown> => {
  const json = await page
    .locator('script[type="application/ld+json"]')
    .textContent({ timeout: 2000 });
  const { offers } = JSON.parse(json ?? "") as { offers: unknown[] };
  return offers[0];
};

test("every public page describes itself", async ({
  page,
  request,
  baseURL,
}) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const path of PUBLIC_PAGES) {
    await page.goto(`${path}${path.includes("?") ? "&" : "?"}utm_source=mail`);

    await expect(page.locator("h1")).toHaveCount(1);
    titles.add(await page.title());
    descriptions.add(await attribute(page, "meta[name=description]"));
    // The address without whatever else is in the link
    const address = `${baseURL}${path}`;
    expect(await attribute(page, "link[rel=canonical]", "href")).toBe(address);
    expect(await attribute(page, "meta[property='og:url']")).toBe(address);
    expect(await attribute(page, "meta[property='og:title']")).toBe(
      await page.title(),
    );
    const picture = await request.get(
      await attribute(page, "meta[property='og:image']"),
    );
    expect(picture.headers()["content-type"]).toMatch(/^image\//);
  }

  expect(titles.size).toBe(PUBLIC_PAGES.length);
  expect(descriptions.size).toBe(PUBLIC_PAGES.length);
  expect([...titles, ...descriptions]).not.toContain("");
});

test("search engines read the price and stock the page shows", async ({
  page,
}) => {
  await page.goto("/products/example-product");
  await expect(page.getByTestId("price")).toHaveText("€20.00");
  await expect(page.getByText("In stock")).toBeVisible();
  expect(await offerOf(page)).toMatchObject({
    price: 20,
    priceCurrency: "EUR",
    availability: "https://schema.org/InStock",
  });

  await page.goto("/products/example-sold-out");
  await expect(page.getByText("Sold out", { exact: true })).toBeVisible();
  expect(await offerOf(page)).toMatchObject({
    availability: "https://schema.org/OutOfStock",
  });

  await page.goto("/products/example-by-the-metre");
  await expect(page.getByTestId("price")).toHaveText("€20.00 per metre");
  expect(await offerOf(page)).toMatchObject({
    priceSpecification: {
      price: 20,
      referenceQuantity: { value: 1, unitCode: "MTR" },
    },
  });
});

test("a changed price is there on the next request", async ({
  page,
  request,
}) => {
  for (const amount of [35, 40]) {
    await changePrice(request, "more-example-1", amount);

    await page.goto("/products/more-example-1");

    await expect(page.getByTestId("price")).toHaveText(`€${amount}.00`);
    expect(await offerOf(page)).toMatchObject({ price: amount });
  }
});

test("the sitemap lists every public page and nothing private", async ({
  request,
  baseURL,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain(`Sitemap: ${baseURL}/sitemap.xml`);
  // Reason: a blocked page is never read, so its noindex would never be seen
  expect(robots).not.toContain("Disallow");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.headers()["content-type"]).toMatch(/xml/);
  const addresses = [
    ...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g),
  ].map(([, address]) => address ?? "");

  expect(
    addresses.filter((address) => address.includes("/products/")),
  ).toHaveLength(EXAMPLE_PRODUCTS);
  expect(
    addresses.filter((address) => !address.includes("/products/")).sort(),
  ).toEqual([`${baseURL}/`, `${baseURL}/about`, `${baseURL}/de/about`]);
  for (const address of addresses)
    expect((await request.get(address)).status(), address).toBe(200);
});

test("one page exists in two languages that point at each other", async ({
  page,
  baseURL,
}) => {
  for (const [language, path] of [
    ["en", "/about"],
    ["de", "/de/about"],
  ] as const) {
    await page.goto(path);

    expect(await attribute(page, "html", "lang")).toBe(language);
    for (const [other, address] of [
      ["en", "/about"],
      ["de", "/de/about"],
      ["x-default", "/about"],
    ] as const)
      expect(
        await attribute(page, `link[rel=alternate][hreflang=${other}]`, "href"),
      ).toBe(`${baseURL}${address}`);
  }
});

test("a CDN may keep public pages, which are the same for a signed-in customer", async ({
  browser,
  request,
}) => {
  const customer = await browser.newContext({ javaScriptEnabled: true });
  await signUp(await customer.newPage());

  for (const path of PUBLIC_PAGES) {
    const answer = await customer.request.get(path);
    const { "cache-control": cache, ...headers } = answer.headers();
    expect(cache, path).toMatch(/^public, .*s-maxage=[1-9]/);
    expect(headers).not.toHaveProperty("set-cookie");
    expect(await answer.text()).toBe(await (await request.get(path)).text());
  }
  for (const path of PRIVATE_PAGES)
    expect((await request.get(path)).headers(), path).toMatchObject({
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
    });
});

test("ordinary links lead to every product", async ({ page }) => {
  await page.goto("/");
  const products = page.locator("a[href^='/products/']");
  const first = await products.count();
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page.getByRole("link", { name: "Previous page" })).toBeVisible();

  expect(first + (await products.count())).toBe(EXAMPLE_PRODUCTS);
});

for (const path of ["/nope", "/products/nope", "/?page=99"])
  test(`${path} answers 404 with a real page`, async ({ page }) => {
    const response = await page.goto(path);

    expect(response?.status()).toBe(404);
    expect(response?.headers()["cache-control"] ?? "").not.toContain("public");
    await expect(page.locator("h1")).toHaveText("Page not found");
  });
