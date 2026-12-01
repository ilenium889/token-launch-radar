// Local replica of the token-radar-01 sealed gate's seven rows, run against an /output dir.
// Usage: node tools/validate.mjs <out-dir> <snapshot.json>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';

const out = process.argv[2];
const snapPath = process.argv[3];
if (!out || !snapPath) {
  console.error('usage: node tools/validate.mjs <out-dir> <snapshot.json>');
  process.exit(2);
}
const snap = JSON.parse(readFileSync(snapPath, 'utf8'));
const snapSlugs = new Set(snap.protocols.map((p) => p.slug));
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const PLAIN = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
function walk(dir, rel = '') {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(join(dir, e.name), p));
    else if (e.isFile()) out.push(p);
  }
  return out.sort();
}

// 1. dashboard_files
{
  const files = walk(join(out, 'dashboard'));
  const bytes = files.reduce((n, f) => n + statSync(join(out, 'dashboard', f)).size, 0);
  const hasHtml = files.includes('index.html');
  const hasCss = files.some((f) => f.endsWith('.css'));
  const hasJs = files.some((f) => f.endsWith('.js'));
  const badName = files.find((f) => f.split('/').some((part) => !PLAIN.test(part)) || f.split('/').some((part) => part.startsWith('.')));
  const netRef = [];
  for (const f of files) {
    const text = readFileSync(join(out, 'dashboard', f), 'utf8');
    if (f.endsWith('.html')) {
      const attrs = [...text.matchAll(/<[^>]+(?:href|src|action|poster|cite|data|background)\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]);
      if (attrs.some((a) => a.startsWith('http://') || a.startsWith('https://'))) netRef.push(`${f}: attribute URL`);
      const styles = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
      if (styles.some((s) => s.includes('http://') || s.includes('https://'))) netRef.push(`${f}: style URL`);
      const inlineImports = [...text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
      if (inlineImports.some((s) => /import\s+[^'"]*['"]https?:/.test(s) || /from\s+['"]https?:/.test(s))) netRef.push(`${f}: inline import URL`);
    }
    if (f.endsWith('.css') && (text.includes('http://') || text.includes('https://'))) netRef.push(`${f}: CSS URL`);
    if (f.endsWith('.js') && (/(?:import\s+[^'"]*|from\s+|require\s*\(\s*|import\s*\()\s*['"]https?:/.test(text))) netRef.push(`${f}: JS import URL`);
  }
  const dashBytes = files.reduce((n, f) => n + statSync(join(out, 'dashboard', f)).size, 0);
  check('dashboard_files', hasHtml && hasCss && hasJs && files.length <= 400 && dashBytes <= 4_194_304 && !badName && netRef.length === 0,
    `${files.length} files, ${dashBytes} bytes${badName ? `, bad name ${badName}` : ''}${netRef.length ? `, ${netRef.join('; ')}` : ''}`);
  void bytes;
}

// 2. board_file
let rows = [];
{
  const raw = readFileSync(join(out, 'board.json'));
  const parsed = JSON.parse(raw.toString('utf8'));
  rows = Array.isArray(parsed) ? parsed : parsed.rows;
  const bad = [];
  for (const r of rows) {
    if (!snapSlugs.has(r.slug)) bad.push(`${r.slug}: invented slug`);
    else if (typeof r.name !== 'string' || r.name.length === 0) bad.push(`${r.slug}: empty name`);
    else if (!Number.isSafeInteger(r.rank) || r.rank <= 0) bad.push(`${r.slug}: rank ${r.rank}`);
    else if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) bad.push(`${r.slug}: implied ${r.implied_value_usd}`);
    else if (!Array.isArray(r.farm_steps)) bad.push(`${r.slug}: farm_steps not an array`);
  }
  const allSame = rows.length >= 2 && rows.every((r) => r.implied_value_usd === rows[0].implied_value_usd);
  check('board_file', rows.length >= 100 && rows.length <= 4000 && raw.length <= 8_388_608 && bad.length === 0 && !allSame,
    `${rows.length} rows, ${raw.length} bytes${bad.length ? `, first bad: ${bad.slice(0, 3).join('; ')}` : ''}${allSame ? ', all implied values equal' : ''}`);
}

// 3. sorted_by_value
{
  const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
  const ranksOk = ranks.every((v, i) => v === i + 1);
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  const orderOk = byRank.every((r, i) => i === 0 || r.implied_value_usd <= byRank[i - 1].implied_value_usd);
  const allSame = rows.length >= 2 && rows.every((r) => r.implied_value_usd === rows[0].implied_value_usd);
  check('sorted_by_value', ranksOk && orderOk && !allSame, `ranks 1..${rows.length} once each: ${ranksOk}, non-increasing: ${orderOk}`);
}

// 4. coverage
{
  const have = new Set(rows.map((r) => r.slug));
  const missing = snap.watchlist.filter((s) => !have.has(s));
  check('coverage', missing.length === 0, `${snap.watchlist.length - missing.length}/${snap.watchlist.length} watchlist slugs covered${missing.length ? `, missing: ${missing.slice(0, 5).join(', ')}` : ''}`);
}

// 5. farm_steps
{
  const bad = [];
  for (const r of rows) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) { bad.push(`${r.slug}: ${r.farm_steps.length} steps`); continue; }
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) bad.push(`${r.slug}: step ${t.length} chars`);
    }
  }
  check('farm_steps', bad.length === 0, bad.length ? `first bad: ${bad.slice(0, 3).join('; ')}` : `all ${rows.length} rows carry 3-12 steps of 20-600 chars`);
}

// 6. screenshots
{
  const names = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  const bad = [];
  for (const n of names) {
    if (!PLAIN.test(n)) bad.push(`${n}: bad name`);
    const buf = readFileSync(join(out, 'screenshots', n));
    if (buf.length > 524_288) bad.push(`${n}: ${buf.length} bytes over cap`);
    const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (!isPng && !isJpeg) bad.push(`${n}: not PNG/JPEG`);
    if (isPng) {
      const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
      if (Math.max(w, h) > 1440 || Math.min(w, h) < 800) bad.push(`${n}: ${w}x${h}`);
    }
    if (isJpeg) {
      let w = 0, h = 0, off = 2;
      while (off < buf.length - 9) {
        if (buf[off] !== 0xff) break;
        const marker = buf[off + 1];
        const len = buf.readUInt16BE(off + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) { h = buf.readUInt16BE(off + 5); w = buf.readUInt16BE(off + 7); break; }
        off += 2 + len;
      }
      if (!w || Math.max(w, h) > 1440 || Math.min(w, h) < 800) bad.push(`${n}: ${w}x${h}`);
    }
  }
  check('screenshots', names.length >= 3 && names.length <= 4 && bad.length === 0, `${names.length} images (${names.join(', ')})${bad.length ? `, ${bad.join('; ')}` : ''}`);
}

// 7. dossier_matches
{
  const stored = readFileSync(join(out, 'dossier.json'));
  const rebuilt = buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
  const match = Buffer.compare(stored, Buffer.from(rebuilt)) === 0;
  check('dossier_matches', match && stored.length <= 1_572_864, `dossier ${stored.length} bytes, byte-identical to buildDossier output: ${match}`);
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? 'ALL 7 GATE ROWS PASS' : `${failed} GATE ROW(S) FAIL`);
process.exit(failed === 0 ? 0 : 1);
