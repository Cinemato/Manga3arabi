// End-to-end check against a running backend + worker (Node 20+, no dependencies):
//   node backend/scripts/e2e.mjs [apiBase] [page files...]
// Signs up a new user, creates a project with a character list, uploads the pages, translates them,
// waits for every page, downloads the chapter as CBZ, and prints credits and timings.
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { tmpdir } from 'node:os';

const [, , apiArg, ...fileArgs] = process.argv;
const api = apiArg ?? 'http://localhost:5080';
const files = fileArgs.length ? fileArgs : ['worker/test-pages/scene/ja_scene_P01.png'];

async function call(method, path, { token, json, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }
  const response = await fetch(api + path, { method, headers, body });
  const type = response.headers.get('content-type') ?? '';
  const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer());
  if (!response.ok) throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(data)}`);
  return data;
}

const started = Date.now();
const email = `e2e-${Date.now()}@test.local`;
const { token } = await call('POST', '/api/auth/register', { json: { email, password: 'password-123', displayName: 'E2E' } });

const project = await call('POST', '/api/projects', { token, json: { title: 'E2E chapter', sourceLanguage: 'auto', arabicStyle: 'msa' } });
await call('PUT', `/api/projects/${project.id}`, {
  token,
  json: {
    characters: [
      { arabic: 'مجدي', sourceNames: ['Majdy', 'MAJDY', 'マジディ', '마지디', '马吉迪'], gender: 'male', about: 'A shy schoolboy.' },
      { arabic: 'سعاد', sourceNames: ['Suad', 'SUAD', 'スアード', '수아드', '苏阿德'], gender: 'female', about: 'A confident schoolgirl.' },
      { arabic: 'بيبر', sourceNames: ['Pepper', 'ペッパー', '페퍼', '小辣椒'], gender: 'female', about: 'A young witch; she talks to her cat.' },
      { arabic: 'كاروت', sourceNames: ['Carrot'], gender: 'male', about: "Pepper's cat. He never speaks." },
    ],
    notes: 'Majdy and Suad talk to each other. On Pepper pages, Pepper talks to her male cat Carrot.',
  },
});

const form = new FormData();
for (const file of files) form.append('files', new Blob([await readFile(file)]), basename(file));
const upload = await call('POST', `/api/projects/${project.id}/pages`, { token, form });
console.log(`uploaded ${upload.added.length} pages, skipped ${upload.skipped.length}`);

const queued = await call('POST', `/api/projects/${project.id}/translate`, { token, json: {} });
console.log(`queued ${queued.queued}, credits left ${queued.credits.remaining}`);

let status;
for (;;) {
  status = await call('GET', `/api/projects/${project.id}/status`, { token });
  const c = status.counts;
  process.stdout.write(`\r  done ${c.done}  failed ${c.failed}  processing ${c.processing}  queued ${c.queued}   `);
  if (c.queued === 0 && c.processing === 0) break;
  await new Promise((r) => setTimeout(r, 2000));
}
console.log();

const detail = await call('GET', `/api/projects/${project.id}`, { token });
for (const page of detail.pages) {
  console.log(`  ${page.number}. ${page.fileName}: ${page.status}${page.errorCode ? ' (' + page.errorCode + ')' : ''}, ${page.textBlocks ?? '-'} text blocks`);
}
const credits = await call('GET', '/api/credits', { token });
console.log(`credits: used ${credits.used}, reserved ${credits.reserved}, remaining ${credits.remaining} of ${credits.allowance}`);

if (detail.counts.done > 0) {
  const archive = await call('GET', `/api/projects/${project.id}/download?format=cbz`, { token });
  const out = join(tmpdir(), `e2e-${project.id.slice(0, 8)}.cbz`);
  await writeFile(out, archive);
  console.log(`downloaded ${out} (${Math.round(archive.length / 1024)} KB)`);
}
console.log(`total ${(Date.now() - started) / 1000}s`);
console.log(JSON.stringify({ projectId: project.id, token }));
