import { useSyncExternalStore, type ReactElement } from "react";
import { useNavigation } from "react-router";

const neverChanges = (): (() => void) => () => undefined;

interface Props {
  readonly children: string;
}

/**
 * Submits its form once: off until the page can handle it, and while it's being handled.
 * @param props Label as children
 * @returns The button
 */
export function SubmitButton({ children }: Props): ReactElement {
  const inBrowser = useSyncExternalStore(
    neverChanges,
    () => true,
    () => false,
  );
  const { state } = useNavigation();
  return (
    <button type="submit" disabled={!inBrowser || state !== "idle"}>
      {children}
    </button>
  );
}
