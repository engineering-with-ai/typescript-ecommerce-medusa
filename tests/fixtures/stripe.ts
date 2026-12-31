import type { MedusaContainer } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";
import * as http from "http";
import type { AddressInfo } from "net";
import Stripe from "stripe";

export const WEBHOOK = "/hooks/payment/stripe_stripe";
export const WEBHOOK_SECRET = "whsec_stand_in";

/** What Stripe sends to the webhook. */
export interface StripeMessage {
  readonly body: string;
  readonly headers: Record<string, string>;
}

interface Payment {
  readonly id: string;
  readonly object: "payment_intent";
  readonly currency: string;
  readonly capture_method: string;
  readonly metadata: { session_id: string };
  readonly amount: number;
  readonly amount_received: number;
  readonly status: "requires_payment_method" | "succeeded" | "canceled";
}

interface Refund {
  readonly payment: string;
  readonly amount: number;
}

/** Status and body */
type StripeAnswer = readonly [number, object];

/** Stripe's side of a payment, played by the test. */
export interface StripeStandIn {
  /** The customer pays. Stripe knows it, nobody told Medusa yet. */
  readonly pay: (sessionId: string) => Payment;
  /** The signed message about a payment. */
  readonly message: (payment: Payment, secret?: string) => StripeMessage;
  /** How each payment takes the money, as Medusa asked for it. */
  readonly captureMethods: () => string[];
  /** What Medusa asked to pay back, in cents. */
  readonly refunds: () => readonly Refund[];
  readonly stop: () => void;
}

/**
 * Stands in for Stripe's API. Medusa's real Stripe provider talks to it, nothing leaves this machine.
 * @param container Medusa container with the Stripe provider switched on
 * @returns Stripe's side of the payments
 */
export async function startStripe(
  container: MedusaContainer,
): Promise<StripeStandIn> {
  const payments = new Map<string, Payment>();
  const refunds: Refund[] = [];

  const refund = (form: URLSearchParams): StripeAnswer => {
    const payment = form.get("payment_intent") ?? "";
    refunds.push({ payment, amount: Number(form.get("amount")) });
    return [200, { id: `re_${refunds.length}`, object: "refund" }];
  };
  const save = (form: URLSearchParams, known?: Payment): StripeAnswer => {
    const payment: Payment = {
      id: `pi_${payments.size + 1}`,
      object: "payment_intent",
      currency: form.get("currency") ?? "",
      capture_method: form.get("capture_method") ?? "",
      metadata: { session_id: form.get("metadata[session_id]") ?? "" },
      amount: Number(form.get("amount")),
      amount_received: 0,
      status: "requires_payment_method",
      ...known,
    };
    payments.set(payment.id, payment);
    const refunded = refunds.some((refund) => refund.payment === payment.id);
    return [200, { ...payment, latest_charge: { refunded } }];
  };
  const answer = (url: string, form: URLSearchParams): StripeAnswer => {
    const [, , kind, id, action] = url.replace(/\?.*/, "").split("/");
    if (kind === "refunds") return refund(form);
    const known = payments.get(id ?? "");
    if (kind !== "payment_intents" || (id !== undefined && !known))
      return [404, { error: { message: url } }];
    if (action === undefined) return save(form, known);
    // Stripe refuses to cancel once the money is there, and Medusa's provider relies on it
    if (known?.status === "succeeded")
      return [
        400,
        {
          error: {
            type: "invalid_request_error",
            code: "payment_intent_unexpected_state",
            message: `This payment has already succeeded, no ${action}`,
            payment_intent: known,
          },
        },
      ];
    return save(form, known && { ...known, status: "canceled" });
  };
  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const [status, json] = answer(
        request.url ?? "",
        new URLSearchParams(body),
      );
      response.writeHead(status).end(JSON.stringify(json));
    });
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const stripe = new Stripe("sk_test_stand_in", {
    host: "127.0.0.1",
    port: (server.address() as AddressInfo).port,
    protocol: "http",
  });
  // Reason: Stripe's client takes another address, Medusa's provider has no option to pass one on
  const { paymentProviderService_: providers } = container.resolve(
    Modules.PAYMENT,
  ) as unknown as {
    paymentProviderService_: {
      retrieveProvider: (id: string) => { stripe_: Stripe };
    };
  };
  providers.retrieveProvider("pp_stripe_stripe").stripe_ = stripe;

  return {
    pay: (sessionId): Payment => {
      const payment = [...payments.values()].find(
        ({ metadata }) => metadata.session_id === sessionId,
      );
      if (!payment) throw new Error(`Stripe has no payment for ${sessionId}`);
      const paid = {
        ...payment,
        status: "succeeded",
        amount_received: payment.amount,
      } as const;
      payments.set(paid.id, paid);
      return paid;
    },
    message: (payment, secret = WEBHOOK_SECRET): StripeMessage => {
      const body = JSON.stringify({
        id: `evt_${payment.id}`,
        object: "event",
        type: "payment_intent.succeeded",
        data: { object: payment },
      });
      const signature = stripe.webhooks.generateTestHeaderString({
        payload: body,
        secret,
      });
      return {
        body,
        headers: {
          "content-type": "application/json",
          "stripe-signature": signature,
        },
      };
    },
    captureMethods: () =>
      [...payments.values()].map(({ capture_method }) => capture_method),
    refunds: () => refunds,
    stop: () => server.close(),
  };
}
