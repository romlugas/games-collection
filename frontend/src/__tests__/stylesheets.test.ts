import { describe, expect, it } from 'vitest';
import modalSource from '../components/Modal.tsx?raw';

// ROM-124: Vite returns an empty string for raw CSS imports under Vitest, which made every check below
// pass on nothing. Read the files with Node instead (no @types/node here, as in motion.test.ts).
const nodeFs = 'node:fs';
const { readdirSync, readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as {
  readdirSync: (d: string) => string[];
  readFileSync: (p: string, enc: string) => string;
};
const sheets: [string, string][] = readdirSync('src')
  .filter((f) => f.endsWith('.css'))
  .map((f) => [f, readFileSync(`src/${f}`, 'utf8')]);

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
  it('reads the real content of the stylesheets', () => {
    expect(sheets.map(([name]) => name)).toEqual(expect.arrayContaining(['legacy.css', 'theme.css']));
    for (const [name, css] of sheets) expect(css, `${name} was read as empty`).toContain('{');
  });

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
});
