import { describe, expect, it } from "vitest";
import { mainText, parseInline, parseMarkdown } from "./markdown";

describe("mainText", () => {
  it("finds the answer in agent outputs", () => {
    expect(mainText({ result: "### Hi" })).toBe("### Hi");
    expect(mainText({ approved: true, summary: "Ready" })).toBe("Ready");
    expect(mainText("plain")).toBe("plain");
  });
  it("leaves structured data to the JSON view", () => {
    expect(mainText({ approved: false, score: 3 })).toBeNull();
    expect(mainText(null)).toBeNull();
    expect(mainText(["a"])).toBeNull();
  });
});

describe("parseMarkdown", () => {
  it("parses the blocks agents write", () => {
    const blocks = parseMarkdown(
      "### Summary\n\nFirst **bold** line\ncontinues.\n\n---\n\n1. One\n2. Two\n\n* a\n  * nested\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> note",
    );
    expect(blocks.map((b) => b.t)).toEqual(["h", "p", "hr", "ol", "ul", "table", "quote"]);
    expect(blocks[0]).toMatchObject({ t: "h", level: 3 });
    expect(blocks[3]).toMatchObject({ items: [{ c: [{ v: "One" }] }, { c: [{ v: "Two" }] }] });
    expect(blocks[4]).toMatchObject({ items: [{ c: [{ t: "text", v: "a" }], sub: [[{ t: "text", v: "nested" }]] }] });
    expect(blocks[5]).toMatchObject({ head: [[{ v: "A" }], [{ v: "B" }]], rows: [[[{ v: "1" }], [{ v: "2" }]]] });
  });
  it("keeps a numbered list going across blank lines, with nested bullets", () => {
    const blocks = parseMarkdown("1. **Tax:** high\n   * Sales: 8%\n   * DMV: 1%\n\n2. Fees\n\nAfter");
    expect(blocks.map((b) => b.t)).toEqual(["ol", "p"]);
    expect(blocks[0]).toMatchObject({ items: [{ sub: [[{ v: "Sales: 8%" }], [{ v: "DMV: 1%" }]] }, { c: [{ v: "Fees" }], sub: [] }] });
  });
  it("drops markdown escapes", () => {
    expect(parseInline("costs \\$15")).toEqual([{ t: "text", v: "costs $15" }]);
  });
  it("turns LaTeX-style money into plain text", () => {
    expect(parseMarkdown("Limit: $\\$15,000.00$ total")).toEqual([{ t: "p", c: [{ t: "text", v: "Limit: $15,000.00 total" }] }]);
  });
  it("keeps code blocks verbatim", () => {
    expect(parseMarkdown("```\n**x**\n```")).toEqual([{ t: "code", v: "**x**" }]);
  });
});

describe("parseInline", () => {
  it("handles bold, italic, code and links", () => {
    expect(parseInline("a **b** *c* `d` [e](https://x.org)")).toEqual([
      { t: "text", v: "a " },
      { t: "strong", c: [{ t: "text", v: "b" }] },
      { t: "text", v: " " },
      { t: "em", c: [{ t: "text", v: "c" }] },
      { t: "text", v: " " },
      { t: "code", v: "d" },
      { t: "text", v: " " },
      { t: "link", href: "https://x.org", c: [{ t: "text", v: "e" }] },
    ]);
  });
  it("does not turn unsafe links into anchors", () => {
    const parts = parseInline("[x](javascript:alert(1))");
    expect(parts.every((p) => p.t === "text")).toBe(true);
    expect(parts.map((p) => (p.t === "text" ? p.v : "")).join("")).toBe("[x](javascript:alert(1))");
  });
});
