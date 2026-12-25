'use client';

import { Fragment, type ReactNode } from 'react';

/**
 * Lightweight, XSS-safe React markdown renderer for Flavion Genie messages.
 * Zero dangerouslySetInnerHTML — renders React elements strictly.
 * Supports: headings (#, ##, ###), bold (**text**), italic (*text*),
 * inline code (`code`), bullet lists (- / *), ordered lists (1.), paragraphs.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${i}`} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${i}`}
          className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--ink)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}-i-${i}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
    i += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function SafeMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const raw = lines[idx] ?? '';
    const line = raw.trim();

    if (!line) {
      idx += 1;
      continue;
    }

    // Heading (### / ## / #)
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      const text = headingMatch[2]!;
      blocks.push(
        <p
          key={`h-${idx}`}
          className={
            level === 1
              ? 'text-base font-bold text-[var(--ink)]'
              : 'text-sm font-bold text-[var(--ink)]'
          }
        >
          {renderInline(text, `h-${idx}`)}
        </p>,
      );
      idx += 1;
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (idx < lines.length && /^[-*•]\s+/.test((lines[idx] ?? '').trim())) {
        items.push((lines[idx] ?? '').trim().replace(/^[-*•]\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ul key={`ul-${idx}`} className="list-disc space-y-1 pl-5">
          {items.map((item, j) => (
            <li key={j}>{renderInline(item, `ul-${idx}-${j}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (idx < lines.length && /^\d+\.\s+/.test((lines[idx] ?? '').trim())) {
        items.push((lines[idx] ?? '').trim().replace(/^\d+\.\s+/, ''));
        idx += 1;
      }
      blocks.push(
        <ol key={`ol-${idx}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, j) => (
            <li key={j}>{renderInline(item, `ol-${idx}-${j}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (collapse contiguous non-empty, non-list lines)
    const paraLines: string[] = [];
    while (
      idx < lines.length &&
      (lines[idx] ?? '').trim() !== '' &&
      !/^(#{1,3}\s+|[-*•]\s+|\d+\.\s+)/.test((lines[idx] ?? '').trim())
    ) {
      paraLines.push((lines[idx] ?? '').trim());
      idx += 1;
    }
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {paraLines.map((pl, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {renderInline(pl, `p-${idx}-${j}`)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return <div className="space-y-2.5 text-sm leading-relaxed">{blocks}</div>;
}
