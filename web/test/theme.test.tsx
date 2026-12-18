import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import postcss from 'postcss';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { themeColors } from '../deploy/themeColors';
import { ThemeToggle } from '../src/components/ui/ThemeToggle';

test('first paint is light unless dark mode was saved, including when storage fails', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script && html.indexOf(script) < html.indexOf('</head>'));
  for (const value of ['light', 'dark', null, 'unknown', 'blocked']) {
    const dataset: { theme?: string } = {};
    const localStorage = { getItem(key: string) {
      if (value === 'blocked') throw new Error('Storage disabled');
      return key === 'hsmibot_theme' ? value : null;
    } };
    runInNewContext(script, { localStorage, document: { documentElement: { dataset } } });
    assert.equal(dataset.theme === 'dark', value === 'dark');
  }
});

test('the theme switch has a localized name and cannot submit a form', () => {
  const vi = renderToStaticMarkup(<ThemeToggle lang="vi" />);
  assert.match(vi, /type="button"/);
  assert.match(vi, /aria-label="Chuyển sang giao diện tối"/);
  assert.match(renderToStaticMarkup(<ThemeToggle lang="en" />), /aria-label="Switch to dark mode"/);
});

test('theme keeps the original light colors and distinguishes background, text, border and translucent variants', async () => {
  const { css } = await postcss([themeColors()]).process(`@layer utilities {
    .card { background-color: var(--color-white); color: #0F172A; border-color: var(--color-slate-200) }
    .warning:hover { background-color: color-mix(in oklab, var(--color-amber-50) 80%, transparent); color: var(--color-amber-700) }
    .danger { color: var(--color-rose-600) }
  }`, { from: undefined });
  assert.ok(css.includes('var(--ui-surface, var(--color-white))'));
  assert.ok(css.includes('var(--ui-heading, #0F172A)'));
  assert.ok(css.includes('var(--ui-line, var(--color-slate-200))'));
  assert.ok(css.includes('var(--ui-amber-soft, var(--color-amber-50)) 80%'));
  assert.ok(css.includes('var(--ui-amber, var(--color-amber-700))'));
  assert.ok(css.includes('var(--ui-rose, var(--color-rose-600))'));
  assert.ok(css.includes(':root[data-theme="dark"]'));
});

test('white labels, action buttons, SVG paints and camera overlays retain their original colors', async () => {
  const fixtures = [
    '.action { background-color: var(--color-blue-600); color: var(--color-white) }',
    '.map { fill: var(--color-white); stroke: #0F172A }',
    '.overlay { background-color: color-mix(in oklab, var(--color-white) 10%, transparent) }',
    '.preview { background-color: var(--color-slate-950) }',
  ];
  const { css } = await postcss([themeColors()]).process(`@layer utilities { ${fixtures.join(' ')} }`, { from: undefined });
  for (const rule of fixtures) assert.ok(css.includes(rule));
});
