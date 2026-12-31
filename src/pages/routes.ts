import {
  index,
  layout,
  route,
  type RouteConfig,
} from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("products/:handle", "routes/product.tsx"),
  layout("routes/private/layout.tsx", [
    route("cart", "routes/private/cart.tsx"),
    route("checkout", "routes/private/address.tsx"),
    route("checkout/payment", "routes/private/payment.tsx"),
    route("orders/:id", "routes/private/order.tsx"),
    route("account", "routes/private/account.tsx"),
  ]),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
