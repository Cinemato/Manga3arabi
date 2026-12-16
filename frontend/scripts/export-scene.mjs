// Export the landing page's demo manga page (MangaScene) as standalone HTML, one per language,
// for the worker's test set. Run from frontend/: node scripts/export-scene.mjs <out-dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const out = resolve(process.argv[2] ?? 'scene-export');
mkdirSync(out, { recursive: true });

const fonts = ['noto-sans-jp/700', 'noto-sans-sc/700', 'noto-sans-kr/700', 'bangers/400', 'cairo/700']
  .map((f) => `<link rel="stylesheet" href="${pathToFileURL(resolve('node_modules/@fontsource', `${f}.css`)).href}">`)
  .join('');

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { default: MangaScene } = await server.ssrLoadModule('/src/components/landing/MangaScene.jsx');

// File prefixes follow the worker's convention (cn = Chinese, kr = Korean, ar = reference Arabic).
for (const [lang, prefix] of [['ja', 'ja'], ['zh', 'cn'], ['ko', 'kr'], ['en', 'en'], ['ar', 'ar']]) {
  const svg = renderToStaticMarkup(React.createElement(MangaScene, { lang, title: 'Manga3arabi demo page' }));
  const html = `<!doctype html><html><head><meta charset="utf-8">${fonts}
<style>html,body{margin:0;background:#fff}svg{display:block;width:1200px;height:1680px}</style></head>
<body>${svg}</body></html>`;
  writeFileSync(resolve(out, `${prefix}_scene_P01.html`), html);
}
await server.close();
console.log(`written to ${out}`);
