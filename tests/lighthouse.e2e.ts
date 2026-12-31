import { chromium, expect, test } from "@playwright/test";

const PORT = 9222;

test("Lighthouse gives 100 for SEO, and nothing moves while a page loads", async ({
  baseURL,
}) => {
  test.setTimeout(120_000);
  const { default: lighthouse } = await import("lighthouse"); // only comes as an ES module
  const browser = await chromium.launch({
    args: [`--remote-debugging-port=${PORT}`, "--ignore-certificate-errors"],
  });

  for (const path of ["/", "/de/about", "/products/example-product"]) {
    const result = await lighthouse(`${baseURL}${path}`, {
      port: PORT,
      onlyCategories: ["seo", "performance"],
      logLevel: "error",
    });
    const { audits, categories } = result?.lhr ?? {};

    const failed = categories?.seo?.auditRefs
      .map(({ id }) => id)
      .filter((id) => audits?.[id]?.score === 0);
    expect(failed, path).toEqual([]);
    expect(categories?.seo?.score, path).toBe(1);
    expect(audits?.["cumulative-layout-shift"]?.numericValue, path).toBe(0);
    expect(audits?.["unsized-images"]?.score, path).toBe(1);
  }
  await browser.close();
});
