#!/usr/bin/env node
/**
 * Builds a side-by-side review page for the MahaVastu room-zone corpus: every scanned page of the
 * source PDFs next to the entries transcribed from it, with a checkbox per entry, so a consultant
 * can confirm nothing was missed or misread.
 *
 *   node scripts/corpus-review.mjs --pdf-dir ~/Desktop/TotalVastu --out corpus-review.html
 *
 * Needs poppler's `pdftoppm` (apt install poppler-utils). The output is one self-contained HTML file.
 */
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), [])
);
const pdfDir = resolve(args['pdf-dir'] ?? '.');
const out = resolve(args.out ?? 'corpus-review.html');
const dpi = Number(args.dpi ?? 80);
const corpus = JSON.parse(readFileSync(join(here, '../lib/vastu-engine/seed/mahavastu_room_zones_v1.json'), 'utf8'));
const ZONES = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** All entries (and room-type notes) keyed by book page. */
const byPage = new Map();
const push = (page, row) => byPage.set(page, [...(byPage.get(page) ?? []), row]);
for (const rt of corpus.roomTypes) {
  if (rt.note) push(rt.page, { kind: 'note', id: `${rt.key}:note`, roomType: rt.label, text: rt.note });
  for (const z of ZONES) {
    const e = rt.zones[z];
    push(e.page, { kind: 'entry', id: `${rt.key}:${z}`, roomType: rt.label, zone: z, ...e });
  }
}

const pages = [];
for (const f of corpus.source.files) {
  const [from, to] = f.pages.split('-').map(Number);
  const tmp = mkdtempSync(join(tmpdir(), 'corpus-review-'));
  try {
    execFileSync('pdftoppm', ['-r', String(dpi), '-jpeg', join(pdfDir, f.file), join(tmp, 'p')]);
    const imgs = readdirSync(tmp).filter(n => n.endsWith('.jpg')).sort();
    if (imgs.length !== to - from + 1) {
      console.warn(`${f.file}: ${imgs.length} pages, corpus expects ${to - from + 1} (book pages ${f.pages})`);
    }
    imgs.forEach((name, i) => {
      pages.push({ file: f.file, pdfPage: i + 1, bookPage: from + i, img: readFileSync(join(tmp, name)).toString('base64') });
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const verdictColor = { ideal: '#047857', acceptable: '#92400e', avoid: '#b91c1c' };
const total = corpus.roomTypes.length * ZONES.length;
const inferred = corpus.roomTypes.reduce((n, rt) => n + ZONES.filter(z => !rt.zones[z].verdictExplicit).length, 0);

const coverage = corpus.roomTypes
  .map(rt => {
    const cells = ZONES.map(z => {
      const e = rt.zones[z];
      return `<td title="${esc(e.effect)}" style="color:${verdictColor[e.verdict]}">${e.verdict[0].toUpperCase()}${e.verdictExplicit ? '' : '?'}</td>`;
    }).join('');
    return `<tr><th>${esc(rt.label)}</th>${cells}</tr>`;
  })
  .join('');

const sections = pages
  .map(p => {
    const rows = byPage.get(p.bookPage) ?? [];
    const list = rows.length
      ? rows
          .map(r =>
            r.kind === 'note'
              ? `<label class="row note"><input type="checkbox" data-id="${r.id}"> <b>${esc(r.roomType)}: note</b><br>${esc(r.text)}</label>`
              : `<label class="row"><input type="checkbox" data-id="${r.id}"> <b>${esc(r.roomType)} · ${r.zone}</b>
                 <span class="v" style="background:${verdictColor[r.verdict]}">${r.verdict}${r.verdictExplicit ? '' : ' (inferred)'}</span>
                 ${r.rotation ? `<span class="v" style="background:#334155">${r.rotation}</span>` : ''}
                 ${r.idealFor ? `<span class="v" style="background:#6d28d9">${esc(r.idealFor)}</span>` : ''}
                 <br>${esc(r.effect)}</label>`
          )
          .join('')
      : '<p class="empty">No table entries were taken from this page. Check whether it holds anything that should be a rule.</p>';
    return `<section id="p${p.bookPage}">
      <div class="scan"><button onclick="this.nextElementSibling.classList.toggle('flip')">Rotate 180°</button>
        <img src="data:image/jpeg;base64,${p.img}" alt="${esc(p.file)} page ${p.pdfPage}"></div>
      <div class="entries"><h2>Book p. ${p.bookPage} <small>${esc(p.file)}, PDF page ${p.pdfPage}</small></h2>${list}</div>
    </section>`;
  })
  .join('');

writeFileSync(
  out,
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Corpus review: ${esc(corpus.version)}</title>
<style>
body{font:14px/1.45 system-ui,sans-serif;margin:0;color:#0f172a;background:#fffbf5}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #e5e0da;padding:10px 20px;z-index:2}
main{padding:20px}
table{border-collapse:collapse;margin:10px 0 24px}td,th{border:1px solid #e5e0da;padding:3px 6px;text-align:center}th{text-align:left}
section{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;border-top:2px solid #e5e0da;padding:20px 0}
.scan img{width:100%;border:1px solid #ccc;transition:transform .2s}.scan img.flip{transform:rotate(180deg)}
.row{display:block;padding:8px 10px;margin:6px 0;background:#fff;border:1px solid #e5e0da;border-radius:8px;cursor:pointer}
.row:has(input:checked){background:#ecfdf5;border-color:#6ee7b7}.note{background:#f8fafc}
.v{color:#fff;border-radius:4px;padding:0 6px;font-size:11px;margin-left:6px}
.empty{color:#92400e;background:#fffbeb;padding:8px;border-radius:8px}h2 small{font-weight:normal;color:#64748b;font-size:12px}
</style></head><body>
<header><b>${esc(corpus.source.title)}</b> · ${total} entries, ${inferred} with inferred verdicts ·
  <span id="progress"></span> checked · <button id="reset">Clear ticks</button></header>
<main>
<p>Tick each entry once you have compared it with the scan on its left: the zone, the verdict and the meaning of the effect.
Ticks are kept in this browser. <b>?</b> in the table = the verdict was read from the wording, not stated in the book.</p>
<table><tr><th>Room type</th>${ZONES.map(z => `<th>${z}</th>`).join('')}</tr>${coverage}</table>
${sections}
</main>
<script>
const key='corpus-review:${esc(corpus.version)}';const saved=JSON.parse(localStorage.getItem(key)||'{}');
const boxes=[...document.querySelectorAll('input[type=checkbox]')];
const show=()=>{document.getElementById('progress').textContent=boxes.filter(b=>b.checked).length+' / '+boxes.length};
boxes.forEach(b=>{b.checked=!!saved[b.dataset.id];b.onchange=()=>{saved[b.dataset.id]=b.checked;localStorage.setItem(key,JSON.stringify(saved));show()}});
document.getElementById('reset').onclick=()=>{localStorage.removeItem(key);boxes.forEach(b=>b.checked=false);show()};show();
</script></body></html>`
);
console.log(`Wrote ${out}: ${pages.length} pages, ${total} entries (${inferred} inferred verdicts)`);
