import { describe, expect, it } from 'vitest';
import modalSource from '../components/Modal.tsx?raw';

const sheets = Object.entries(
  import.meta.glob<string>('../*.css', { query: '?raw', import: 'default', eager: true }),
);

/** Every rule prelude (selector or at-rule header), at any depth. Throws on unbalanced braces. */
function preludes(css: string): string[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  let depth = 0;
  let buf = '';
  for (const ch of clean) {
    if (ch === '{') {
      out.push(buf.trim());
      depth++;
      buf = '';
    } else if (ch === '}' || ch === ';') {
      if (ch === '}') depth--;
      buf = '';
    } else buf += ch;
  }
  expect(depth, 'unbalanced braces').toBe(0);
  return out;
}

describe('stylesheets', () => {
  // ROM-56: legacy.css had a stray `.picked` line that swallowed the next selector, and its rules
  // are all nested in `.legacy { }`, so anything rendered outside a `.legacy` ancestor is unstyled.
  it.each(sheets)('%s has balanced braces and no stray text before a selector', (name, css) => {
    for (const p of preludes(css)) {
      expect(p, `stray text before a rule in ${name}`).not.toMatch(/[^,\s]\s*\n\s*[^\s]/);
    }
  });

  it('Modal carries the .legacy scope its form styles need', () => {
    expect(modalSource).toContain('className="legacy"');
  });

  // ROM-120: a hardcoded colour in legacy.css beat theme.css and gave 2.9:1 on dialog buttons in the
  // light theme. Text on the accent background has to follow the theme (or the forced-colours palette).
  it.each(sheets)('%s never hardcodes the text colour of .btn-primary', (_name, css) => {
    for (const [, body] of css.matchAll(/\.btn-primary\b[^{}]*\{([^{}]*)\}/g)) {
      for (const [, colour] of body.matchAll(/(?:^|;)\s*color:\s*([^;]+)/g)) {
        expect(['var(--on-accent)', 'HighlightText']).toContain(colour.trim());
      }
    }
  });
});
