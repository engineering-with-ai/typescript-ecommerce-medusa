import type { MedusaContainer } from "@medusajs/framework/types";
import { Modules } from "@medusajs/framework/utils";
import * as http from "http";
import type { AddressInfo } from "net";
import Stripe from "stripe";

export const WEBHOOK_SECRET = "whsec_stand_in";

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

/** Stripe's side of a payment, played by the test. */
export interface StripeStandIn {
  /** The customer pays. Stripe knows it, nobody told Medusa yet. */
  readonly pay: (sessionId: string) => Payment;
  /** Body and signature of the message Stripe sends about a payment. */
  readonly message: (
    payment: Payment,
    secret?: string,
  ) => { body: string; signature: string };
  /** How each payment takes the money, as Medusa asked for it. */
  readonly captureMethods: () => string[];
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
  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const [, , kind, id, action] = (request.url ?? "").split(/[/?]/);
      const known = payments.get(id ?? "");
      if (kind !== "payment_intents" || (id !== undefined && !known)) {
        response
          .writeHead(404)
          .end(JSON.stringify({ error: { message: request.url } }));
        return;
      }
      const form = new URLSearchParams(body);
      const payment: Payment = {
        id: `pi_${payments.size + 1}`,
        object: "payment_intent",
        currency: form.get("currency") ?? "",
        capture_method: form.get("capture_method") ?? "",
        metadata: { session_id: form.get("metadata[session_id]") ?? "" },
        amount: Number(form.get("amount")),
        amount_received: 0,
        ...known,
        ...(action === "cancel"
          ? { status: "canceled" }
          : { status: known?.status ?? "requires_payment_method" }),
      };
      payments.set(payment.id, payment);
      response.writeHead(200).end(JSON.stringify(payment));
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
    message: (
      payment,
      secret = WEBHOOK_SECRET,
    ): { body: string; signature: string } => {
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
      return { body, signature };
    },
    captureMethods: () =>
      [...payments.values()].map(({ capture_method }) => capture_method),
    stop: () => server.close(),
  };
}
