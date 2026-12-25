export interface SnippetPart {
  text: string;
  marked: boolean;
}

export function parseSnippet(html: string): SnippetPart[] {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  return [...body.childNodes]
    .map((node) => ({ text: node.textContent ?? "", marked: node.nodeName === "MARK" }))
    .filter(({ text }) => text !== "");
}
