import { lengthPrice } from "./length-price";

test("prices a cut piece and rounds to what the currency can pay", () => {
  expect(lengthPrice(20, 150, "eur")).toBe(30);
  expect(lengthPrice(9.99, 33, "eur")).toBe(3.3);
  expect(lengthPrice(999, 33, "jpy")).toBe(330);
});
