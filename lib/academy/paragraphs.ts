/** Every non-empty line is a paragraph, whether authors separate them with one or two line breaks. */
export function splitParagraphs(text: string | null | undefined): string[] {
  return (text ?? "")
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
