import { splitParagraphs } from "@/lib/academy/paragraphs";

/** Renders each line of lesson text as its own paragraph. */
export function AcademyParagraphs({ text, className, as: Tag = "p" }: { text: string | null | undefined; className?: string; as?: "p" | "em" }) {
  const paragraphs = splitParagraphs(text);
  if (paragraphs.length < 2) return <Tag className={className}>{text}</Tag>;
  return (
    <>
      {paragraphs.map((paragraph, index) => (
        <Tag key={index} className={className ? `${className} academy-c-para` : "academy-c-para"}>
          {paragraph}
        </Tag>
      ))}
    </>
  );
}
