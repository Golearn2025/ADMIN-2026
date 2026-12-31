import { AcademyQuote } from "./AcademyQuote";

type AcademyScenarioProps = {
  heading: string;
  quote: string | null;
  prompt: string;
};

export function AcademyScenario({ heading, quote, prompt }: AcademyScenarioProps) {
  return (
    <section>
      <p className="kicker">{heading}</p>
      {quote ? <AcademyQuote quote={quote} /> : null}
      <p className="academy-c-prompt">{prompt}</p>
    </section>
  );
}
