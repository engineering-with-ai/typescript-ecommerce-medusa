import type { ReactElement } from "react";
import { Link } from "react-router";
import { describePage } from "../../describe-page";
import { languageOf } from "../../language";
import type { Route } from "./+types/about";

const PATHS = { en: "/about", de: "/de/about" } as const;
const TEXTS = {
  en: {
    title: "About this shop",
    description: "Who runs this shop and how to reach us.",
    body: "Write here who runs the shop, where you are and how customers reach you.",
  },
  de: {
    title: "Über diesen Shop",
    description: "Wer diesen Shop betreibt und wie Sie uns erreichen.",
    body: "Schreiben Sie hier, wer den Shop betreibt, wo Sie sind und wie Kunden Sie erreichen.",
  },
} as const;

/**
 * Describes the page in its own language and points to the other one.
 * @param args Route arguments
 * @returns Tags for the head
 */
export function meta({
  matches,
  location,
}: Route.MetaArgs): Route.MetaDescriptors {
  const language = languageOf(location.pathname);
  return describePage(matches[0].loaderData, {
    ...TEXTS[language],
    path: PATHS[language],
    languages: PATHS,
  });
}

/**
 * One text in two languages, at two addresses.
 * @param props Route props
 * @returns The page
 */
export default function About({ matches }: Route.ComponentProps): ReactElement {
  const language = languageOf(matches.at(-1)?.pathname ?? "/");
  const text = TEXTS[language];
  return (
    <>
      <h1>{text.title}</h1>
      <p>{text.body}</p>
      {language === "en" ? (
        <Link to={PATHS.de} hrefLang="de" lang="de">
          Deutsch
        </Link>
      ) : (
        <Link to={PATHS.en} hrefLang="en" lang="en">
          English
        </Link>
      )}
    </>
  );
}
