import { describe, expect, it } from 'vitest';
import modalSource from '../components/Modal.tsx?raw';

// Read from disk: Vitest replaces CSS imports, `?raw` included, with an empty string, which would let
// every check below pass without seeing a rule. The specifier is a variable because the app's
// tsconfig has no Node types.
const nodeFs = 'node:fs';
const { readdirSync, readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as {
  readdirSync: (p: string) => string[];
  readFileSync: (p: string, enc: string) => string;
};
const sheets = readdirSync('src')
  .filter((f) => f.endsWith('.css'))
  .map((f): [string, string] => [`../${f}`, readFileSync(`src/${f}`, 'utf8')]);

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

/** WCAG 2.x contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('stylesheets', () => {
  it('reads the real content of the stylesheets', () => {
    expect(sheets.length).toBeGreaterThan(5);
    expect(sheets.map(([name]) => name)).toEqual(expect.arrayContaining(['../legacy.css', '../theme.css']));
    for (const [name, css] of sheets) expect(css, `${name} was read as empty`).toContain('{');
  });

  // ROM-56: legacy.css had a stray `.picked` line that swallowed the next selector, and its rules
  // are all nested in `.legacy { }`, so anything rendered outside a `.legacy` ancestor is unstyled.
  it.each(sheets)('%s has balanced braces and no stray text before a selector', (name, css) => {
    for (const p of preludes(css)) {
      expect(p, `stray text before a rule in ${name}`).not.toMatch(/[^,\s]\s*\n\s*[^\s]/);
    }
  });

  // ROM-123: dark text on the danger background was set only for the explicit dark theme, so the
  // "system" theme on a dark OS showed white on light red (2.54:1). The colour comes from a token.
  it.each(sheets)('%s never hardcodes the text colour on the danger background', (_name, css) => {
    for (const [, body] of css.matchAll(/\.(?:btn-danger|toast-error)(?![\w-])[^{}]*\{([^{}]*)\}/g)) {
      for (const [, colour] of body.matchAll(/(?:^|;)\s*color:\s*([^;]+)/g)) {
        expect(['var(--on-danger)', 'HighlightText']).toContain(colour.trim());
      }
    }
  });

  it('--on-danger has at least 4.5:1 contrast in the light, dark and system dark themes', () => {
    const theme = sheets.find(([name]) => name.endsWith('/theme.css'))![1];
    const blocks = [...theme.matchAll(/(:root[^{}]*)\{([^{}]*--danger:[^{}]*)\}/g)];
    expect(blocks.map((b) => b[1].trim())).toEqual([
      ':root',
      ':root[data-obsidian="dark"]', // Includes system dark, resolved by theme-init.js and useTheme.
    ]);
    for (const [, selector, body] of blocks) {
      const token = (name: string) => body.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6});`, 'i'))![1];
      expect(contrast(token('--on-danger'), token('--danger')), selector).toBeGreaterThanOrEqual(4.5);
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

  // ROM-138: .chip is nowrap, so a very long genre on the game sheet ran past the card and was cut off.
  it('lets static chips wrap long text inside their container', () => {
    const theme = sheets.find(([name]) => name.endsWith('/theme.css'))![1];
    const body = theme.match(/\n\.chip-static \{([^{}]*)\}/)![1];
    for (const rule of ['max-width: 100%', 'white-space: normal', 'overflow-wrap: anywhere']) expect(body).toContain(rule);
  });
});
