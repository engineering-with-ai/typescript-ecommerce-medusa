import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
// Reason: the plain import contacts Stripe on every page, this one only when loadStripe is called
import { loadStripe } from "@stripe/stripe-js/pure";
import { useState, type ReactElement, type SubmitEvent } from "react";

interface Props {
  readonly publishableKey: string;
  /** Lets this customer pay exactly this payment */
  readonly clientSecret: string;
  readonly label: string;
}

/**
 * Stripe's own form. Card numbers go from its frame to Stripe, this shop never sees them.
 * @param props Keys from Stripe and the button's label
 * @returns The form
 */
export function StripeForm({
  publishableKey,
  clientSecret,
  label,
}: Props): ReactElement {
  const [stripe] = useState(async () => loadStripe(publishableKey));
  return (
    <Elements stripe={stripe} options={{ clientSecret }} key={clientSecret}>
      <Fields label={label} />
    </Elements>
  );
}

/**
 * Fields and button. After paying, Stripe sends the customer to /checkout/paid.
 * @param props The button's label
 * @returns The inside of the form
 */
function Fields({ label }: Pick<Props, "label">): ReactElement {
  const stripe = useStripe();
  const elements = useElements();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string>();

  const pay = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    if (!stripe || !elements) return;
    setPaying(true);
    // Only comes back if it didn't work, otherwise the browser is on its way
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${location.origin}/checkout/paid` },
    });
    setError(result?.error?.message);
    setPaying(false);
  };
  return (
    <form onSubmit={(event) => void pay(event)}>
      <PaymentElement />
      <button type="submit" disabled={!stripe || paying}>
        {label}
      </button>
      {error === undefined ? null : <p role="alert">{error}</p>}
    </form>
  );
}
