import { Fragment, useMemo, useState, type ReactNode } from "react";
import { mainText, parseMarkdown, type Block, type Inline } from "../lib/markdown";
import { JsonBlock } from "./ui";

/** Renders Markdown text as React elements (never as raw HTML). */
export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return <div className="md">{blocks.map((b, i) => renderBlock(b, i))}</div>;
}

function renderBlock(block: Block, key: number): ReactNode {
  switch (block.t) {
    case "h": {
      const Tag = `h${Math.min(block.level + 1, 6)}` as "h2";
      return <Tag key={key}>{inline(block.c)}</Tag>;
    }
    case "p":
      return <p key={key}>{inline(block.c)}</p>;
    case "ul":
    case "ol": {
      const Tag = block.t;
      return (
        <Tag key={key}>
          {block.items.map((item, i) => (
            <li key={i}>
              {inline(item.c)}
              {item.sub.length > 0 && (
                <ul>
                  {item.sub.map((sub, j) => (
                    <li key={j}>{inline(sub)}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </Tag>
      );
    }
    case "quote":
      return <blockquote key={key}>{inline(block.c)}</blockquote>;
    case "code":
      return <pre key={key} className="json">{block.v}</pre>;
    case "hr":
      return <hr key={key} />;
    case "table":
      return (
        <div key={key} className="table-wrap">
          <table className="table compact">
            <thead>
              <tr>
                {block.head.map((c, i) => (
                  <th key={i}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((c, i) => (
                    <td key={i}>{inline(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function inline(parts: Inline[]): ReactNode {
  return parts.map((p, i) => {
    switch (p.t) {
      case "text":
        return <Fragment key={i}>{p.v}</Fragment>;
      case "strong":
        return <strong key={i}>{inline(p.c)}</strong>;
      case "em":
        return <em key={i}>{inline(p.c)}</em>;
      case "code":
        return <code key={i}>{p.v}</code>;
      case "link":
        return (
          <a key={i} href={p.href} target="_blank" rel="noreferrer noopener">
            {inline(p.c)}
          </a>
        );
    }
  });
}

/**
 * An agent's or a run's output: the answer as formatted text when there is
 * one, with Copy, Download and a switch to the raw JSON.
 */
export function OutputView({
  value,
  empty = "No output",
  fileName = "output",
  maxHeight,
}: {
  value: unknown;
  empty?: string;
  fileName?: string;
  maxHeight?: number;
}) {
  const text = mainText(value);
  const [raw, setRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!text) return <JsonBlock value={value} empty={empty} maxHeight={maxHeight} />;

  const download = () => {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="output-view">
      <div className="output-actions">
        <button className="btn btn-ghost btn-small" onClick={() => setRaw(!raw)}>
          {raw ? "Formatted" : "Raw JSON"}
        </button>
        <button
          className="btn btn-ghost btn-small"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            });
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
        <button className="btn btn-ghost btn-small" onClick={download}>
          Download .md
        </button>
      </div>
      {raw ? (
        <JsonBlock value={value} maxHeight={maxHeight} />
      ) : (
        <div className="prose-block md-wrap" style={maxHeight ? { maxHeight } : undefined}>
          <Markdown text={text} />
        </div>
      )}
    </div>
  );
}
