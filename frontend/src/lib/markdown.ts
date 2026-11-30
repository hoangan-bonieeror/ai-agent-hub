/**
 * A small Markdown parser for agent answers: headings, paragraphs, bullet and
 * numbered lists, quotes, code blocks, tables and rules, with **bold**,
 * *italic*, `code` and [links](https://…) inline. It returns plain data that
 * the Markdown component renders as React elements, so no HTML from a model is
 * ever injected into the page.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "strong"; c: Inline[] }
  | { t: "em"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "link"; href: string; c: Inline[] };

/** A list item and the items nested under it (one level is kept). */
export type ListItem = { c: Inline[]; sub: Inline[][] };

export type Block =
  | { t: "h"; level: number; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "ul" | "ol"; items: ListItem[] }
  | { t: "quote"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "hr" }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] };

const BULLET = /^\s*[-*+]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source
    .replace(/\r\n?/g, "\n")
    // Models sometimes write money as LaTeX math, "$\$15,000$": keep "$15,000".
    .replace(/\$\\\$(\d[\d.,]*[kKmM]?)\$/g, "\\$$$1")
    .split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) body.push(lines[i++]);
      i++;
      blocks.push({ t: "code", v: body.join("\n") });
      continue;
    }
    const heading = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      blocks.push({ t: "h", level: heading[1].length, c: parseInline(heading[2]) });
      i++;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ t: "hr" });
      i++;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const head = cells(line);
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      blocks.push({ t: "table", head, rows });
      continue;
    }
    if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = !BULLET.test(line);
      const pattern = ordered ? NUMBERED : BULLET;
      const base = indent(line);
      const items: { text: string; sub: string[] }[] = [];
      while (i < lines.length) {
        const current = lines[i];
        if (!current.trim()) {
          // A blank line ends the list unless the list goes on after it.
          let next = i + 1;
          while (next < lines.length && !lines[next].trim()) next++;
          const after = lines[next] ?? "";
          if (next < lines.length && (pattern.test(after) || indent(after) > base)) {
            i = next;
            continue;
          }
          break;
        }
        const own = indent(current) <= base ? pattern.exec(current) : null;
        const nested = indent(current) > base ? BULLET.exec(current) ?? NUMBERED.exec(current) : null;
        if (own) items.push({ text: own[1], sub: [] });
        else if (nested && items.length) items[items.length - 1].sub.push(nested[1]);
        else if (indent(current) > base && items.length) {
          // An indented continuation line belongs to the (sub)item above.
          const last = items[items.length - 1];
          if (last.sub.length) last.sub[last.sub.length - 1] += ` ${current.trim()}`;
          else last.text += ` ${current.trim()}`;
        } else break;
        i++;
      }
      blocks.push({
        t: ordered ? "ol" : "ul",
        items: items.map((it) => ({ c: parseInline(it.text), sub: it.sub.map(parseInline) })),
      });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push({ t: "quote", c: parseInline(body.join(" ")) });
      continue;
    }
    const body: string[] = [];
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) body.push(lines[i++].trim());
    blocks.push({ t: "p", c: parseInline(body.join(" ")) });
  }
  return blocks;
}

function indent(line: string): number {
  return line.length - line.trimStart().length;
}

function startsBlock(lines: string[], i: number): boolean {
  const line = lines[i];
  return (
    /^\s*(#{1,6}\s|```|>)/.test(line) ||
    BULLET.test(line) ||
    NUMBERED.test(line) ||
    RULE.test(line) ||
    (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]))
  );
}

function cells(line: string): Inline[][] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => parseInline(cell.trim()));
}

const INLINE = /(`[^`]+`)|(\*\*[^*]+?\*\*|__[^_]+?__)|(\*[^*\s][^*]*?\*|_[^_\s][^_]*?_)|(\[[^\]]+\]\([^)\s]+\))/;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let rest = text;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      out.push({ t: "text", v: unescape(rest) });
      break;
    }
    if (match.index > 0) out.push({ t: "text", v: unescape(rest.slice(0, match.index)) });
    const [token, code, strong, em, link] = match;
    if (code) out.push({ t: "code", v: code.slice(1, -1) });
    else if (strong) out.push({ t: "strong", c: parseInline(strong.slice(2, -2)) });
    else if (em) out.push({ t: "em", c: parseInline(em.slice(1, -1)) });
    else if (link) {
      const m = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(link)!;
      const href = /^https?:\/\//i.test(m[2]) ? m[2] : null;
      out.push(href ? { t: "link", href, c: parseInline(m[1]) } : { t: "text", v: token });
    }
    rest = rest.slice(match.index + token.length);
  }
  return out;
}

/** Markdown escapes such as \$ or \* stand for the character itself. */
function unescape(text: string): string {
  return text.replace(/\\([\\`*_{}[\]()#+\-.!$|>~])/g, "$1");
}

/** Keys whose value is the main text of an output, in order of preference. */
const TEXT_KEYS = ["result", "summary", "answer", "output", "text", "feedback"];

/**
 * The text a person would read as "the answer": a plain string, or the main
 * text field of an object (agents return `{"result": "…"}`). Null when the
 * value is structured data better shown as JSON.
 */
export function mainText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() ? value : null;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of TEXT_KEYS) {
      const v = record[key];
      if (typeof v === "string" && v.trim()) return v;
    }
  }
  return null;
}
