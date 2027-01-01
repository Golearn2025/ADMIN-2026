import { AcademyParagraphs } from "./AcademyParagraphs";

type AcademyQuoteProps = {
  quote: string;
};

export function AcademyQuote({ quote }: AcademyQuoteProps) {
  return (
    <blockquote className="academy-c-quote">
      <span className="academy-c-quote-mark" aria-hidden="true">
        “
      </span>
      <div><AcademyParagraphs text={quote} /></div>
    </blockquote>
  );
}
