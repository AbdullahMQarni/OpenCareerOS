// Usage: node check-text.mjs <pdf> <expected.txt>. Requires Poppler pdftotext.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const [pdf, expected] = process.argv.slice(2);
if (!pdf || !expected) { console.error('Usage: node check-text.mjs <pdf> <expected.txt>'); process.exit(2); }
const tool = process.env.PDFTOTEXT || (process.platform === 'win32' ? 'C:/Program Files/Git/mingw64/bin/pdftotext.exe' : 'pdftotext');
const txt = pdf.replace(/\.pdf$/i, '') + '.txt';
const run = spawnSync(tool, ['-enc', 'UTF-8', pdf, txt], { encoding: 'utf8' });
if (run.error || run.status !== 0) { console.error(run.error || run.stderr); process.exit(2); }
const raw = fs.readFileSync(txt, 'utf8');
// Ignore only layout whitespace and Unicode bidi controls, never Arabic letters/marks.
const clean = s => s.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '').replace(/\s+/gu, ' ').trim();
const compact = s => clean(s).replace(/[ \u2022]/gu, '');
const signature = s => [...s].sort().join('');
const all = clean(raw);
const lines = raw.split(/\r?\n/);
const results = fs.readFileSync(expected, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#')).map(phrase => {
  if (all.includes(clean(phrase))) return { phrase, pass: true, status: 'found', extracted: clean(phrase) };
  const needle = compact(phrase), sig = signature(needle);
  let reordered;
  for (const line of lines) {
    const chars = [...compact(line)], n = [...needle].length;
    for (let i = 0; i + n <= chars.length; i++) {
      if (signature(chars.slice(i, i + n).join('')) === sig) { reordered = line; break; }
    }
    if (reordered) break;
  }
  // Candidate selection is diagnostic only; it never turns a failed phrase into a pass.
  const letters = new Set([...needle]);
  const candidates = lines.filter(l => clean(l)).map(line => ({ line, score: [...new Set([...compact(line)])].filter(c => letters.has(c)).length / Math.max(1, letters.size) })).sort((a,b) => b.score - a.score).slice(0, 3).map(x => x.line);
  return { phrase, pass: false, status: reordered ? 'found-but-reordered' : 'not found', extracted: reordered || null, candidate_lines: candidates };
});
const report = { pdf, extractor: tool, normalization: 'whitespace + bidi controls only', passed: results.filter(r => r.pass).length, total: results.length, results, exact_extracted_output: raw };
fs.writeFileSync(path.join(path.dirname(pdf), path.basename(pdf, '.pdf') + '.check.json'), JSON.stringify(report, null, 2) + '\n');
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'} ${JSON.stringify(r.phrase)}: ${r.status}\n  extracted=${JSON.stringify(r.extracted)}${r.candidate_lines ? '\n  candidates=' + JSON.stringify(r.candidate_lines) : ''}`);
console.log(`Gate: ${report.passed}/${report.total}; exact output: ${txt}`);
if (report.passed !== report.total) { console.log('EXACT EXTRACTED OUTPUT (JSON escaped):\n' + JSON.stringify(raw)); process.exitCode = 1; }