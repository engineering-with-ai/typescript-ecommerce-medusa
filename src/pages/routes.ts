import {
  index,
  layout,
  route,
  type RouteConfig,
} from "@react-router/dev/routes";

// A page belongs in one of the two layouts: public ones are cached and in the sitemap, private ones neither
export default [
  layout("routes/public/layout.tsx", [
    index("routes/public/home.tsx"),
    route("about", "routes/public/about.tsx"),
    route("de/about", "routes/public/about.tsx", { id: "about-in-german" }),
    route("products/:handle", "routes/public/product.tsx"),
  ]),
  layout("routes/private/layout.tsx", [
    route("cart", "routes/private/cart.tsx"),
    route("checkout", "routes/private/address.tsx"),
    route("checkout/payment", "routes/private/payment.tsx"),
    route("checkout/paid", "routes/private/paid.tsx"),
    route("orders/:id", "routes/private/order.tsx"),
    route("account", "routes/private/account.tsx"),
  ]),
  route("sitemap.xml", "routes/sitemap.ts"),
  route("robots.txt", "routes/robots.ts"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
