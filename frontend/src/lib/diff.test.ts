import { describe, expect, it } from "vitest";
import { compareTexts, type DiffLine } from "./diff";

const render = ({ segments }: DiffLine) =>
  segments.map(({ kind, text }) => (kind === "same" ? text : `${kind === "added" ? "+" : "-"}[${text}]`)).join("");

describe("compareTexts", () => {
  it("marks only the words that changed", () => {
    const diff = compareTexts("The fee is $48,000 a year.", "The fee is $52,500 a year.");
    expect(diff.edited).toBe(1);
    expect(diff.lines.map(render)).toEqual(["The fee is -[$48,000]+[$52,500] a year."]);
  });

  it("separates an inserted clause from a renumbered one", () => {
    const before = "4. Notice is 30 days.\n5. Governing law. The law of Azerbaijan applies.";
    const after = "4. Notice is 60 days.\n5. Credits. Alder pays 5%.\n6. Governing law. The law of Azerbaijan applies.";
    const diff = compareTexts(before, after);
    expect(diff).toMatchObject({ added: 1, edited: 2, removed: 0 });
    expect(render(diff.lines[1]!)).toBe("+[5. Credits. Alder pays 5%.]");
  });

  it("reports nothing for equal texts and ignores blank lines", () => {
    const diff = compareTexts("One\n\nTwo", "One\nTwo");
    expect(diff).toMatchObject({ added: 0, edited: 0, removed: 0 });
    expect(diff.lines.every(({ changed }) => !changed)).toBe(true);
  });

  it("keeps removed lines at the end", () => {
    expect(compareTexts("One\nTwo", "One").lines.map(render)).toEqual(["One", "-[Two]"]);
  });
});
