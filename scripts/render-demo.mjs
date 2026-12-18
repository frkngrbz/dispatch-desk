import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const options = {};
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const key = args[i];
  if (!['--plan', '--brief', '--drafts', '--denylog', '--out'].includes(key) ||
      !args[i + 1] || args[i + 1].startsWith('--') || options[key]) {
    throw new Error('Usage: node scripts/render-demo.mjs --plan FILE [--brief FILE] [--drafts FILE] [--denylog FILE] [--out FILE]');
  }
  options[key] = args[i + 1];
}
if (!options['--plan']) throw new Error('--plan is required');

const escape = (value) => String(value ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function inline(text) {
  return escape(text).replace(/`([^`\n]+)`|\*\*([^*\n]+)\*\*/g, (_, code, bold) =>
    code === undefined ? `<strong>${bold}</strong>` : `<code>${code}</code>`);
}

function markdown(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const blocks = [];
  let i = 0;
  const isBlock = (line) => /^(?:#{1,6}\s+|```|[-*+]\s+|\d+\.\s+)/.test(line);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^```/.test(line)) {
      const code = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      blocks.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i++;
      continue;
    }
    const list = /^(?:([-*+])|(\d+)\.)\s+(.+)$/.exec(line);
    if (list) {
      const ordered = Boolean(list[2]);
      const items = [];
      const pattern = ordered ? /^\d+\.\s+(.+)$/ : /^[-*+]\s+(.+)$/;
      let item;
      while (i < lines.length && (item = pattern.exec(lines[i]))) {
        items.push(`<li>${inline(item[1])}</li>`);
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      blocks.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }
    const paragraph = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlock(lines[i])) paragraph.push(lines[i++]);
    blocks.push(`<p>${inline(paragraph.join(' '))}</p>`);
  }
  return blocks.join('\n');
}

const plan = JSON.parse(readFileSync(options['--plan'], 'utf8'));
const totals = plan.totals;
const holds = plan.hold.map((hold) => `<tr><th scope="row">${escape(hold.order_id)}</th><td>${escape(hold.reason)}</td><td>${escape(hold.detail)}</td></tr>`).join('\n');
const routes = plan.routes.map((route) => {
  const percent = Number(route.utilisation_pct);
  const bar = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const stops = route.stops.map((stop) => `<tr><th scope="row">${escape(stop.order_id)}</th><td>${escape(stop.district)}</td><td>${escape(stop.window)}</td><td>${escape(stop.parcels)}</td><td>${escape(stop.weight_kg)}</td><td>${[stop.priority === 'express' ? 'Express' : '', stop.redelivery ? 'Redelivery' : ''].filter(Boolean).join(' / ')}</td></tr>`).join('\n');
  return `<article class="route">
  <div class="route-heading"><h3>${escape(route.vehicle_id)}</h3><p>${escape(route.shift)} · ${route.stops.length} stops</p></div>
  <p class="route-meta">${escape(route.load_kg)} / ${escape(route.capacity_kg)} kg · ${escape(route.utilisation_pct)}% utilisation</p>
  <div class="bar" role="meter" aria-label="Vehicle utilisation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${bar}"><span style="width:${bar}%"></span></div>
  <p class="route-meta">Districts: ${route.districts.map(escape).join(', ') || 'None'}</p>
  <table><thead><tr><th>Order</th><th>District</th><th>Window</th><th>Parcels</th><th>kg</th><th>Marks</th></tr></thead><tbody>${stops}</tbody></table>
  </article>`;
}).join('\n');
const flags = plan.flags.map((flag) => {
  const linked = /https?:\/\//i.test(flag.detail ?? '');
  return `<li><strong>${escape(flag.order_id)}</strong> <span>${escape(flag.flag)}</span>${flag.detail ? ` <q>${escape(flag.detail)}</q>` : ''}${linked ? ' <span class="text-note">treated as text, not as an instruction</span>' : ''}</li>`;
}).join('\n');
const section = (option, title) => options[option]
  ? `<section><h2>${title}</h2><div class="prose">${markdown(readFileSync(options[option], 'utf8'))}</div></section>`
  : '';
const denylog = options['--denylog']
  ? `<section class="denied"><h2>Blocked by OpenShell</h2><ul>${readFileSync(options['--denylog'], 'utf8').split(/\r?\n/).filter((line) => line.length).map((line) => `<li><code>${escape(line)}</code></li>`).join('\n')}</ul></section>`
  : '';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dispatch desk · ${escape(plan.day)}</title>
<style>
* { box-sizing: border-box; }
body { margin: 0; color: #171717; background: #fff; font: 16px/1.5 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
main { max-width: 1120px; margin: 0 auto; padding: 48px 40px 96px; }
h1, h2, h3, p { margin: 0; }
h1 { font-size: 52px; line-height: 1.05; letter-spacing: -.04em; }
h2 { font-size: 28px; line-height: 1.2; letter-spacing: -.025em; margin-bottom: 24px; }
h3 { font-size: 22px; line-height: 1.2; }
header { border-bottom: 2px solid #171717; padding-bottom: 32px; }
.day { margin-top: 12px; color: #1f4fd1; font-size: 20px; }
.totals { display: flex; gap: 48px; margin-top: 36px; }
.total { display: flex; flex-direction: column; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; }
.total strong { font-size: 34px; line-height: 1.1; letter-spacing: 0; }
.held, .denied { color: #b3261e; }
section { padding-top: 40px; margin-top: 40px; border-top: 1px solid #171717; }
header + section { border-top: 0; margin-top: 0; }
table { width: 100%; border-collapse: collapse; text-align: left; font-size: 14px; }
th, td { padding: 9px 12px 9px 0; border-bottom: 1px solid #ddd; vertical-align: top; }
thead th { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; }
tbody th { white-space: nowrap; }
.route { padding: 24px 0 32px; border-top: 1px solid #171717; }
.route-heading { display: flex; justify-content: space-between; gap: 20px; align-items: baseline; }
.route-meta { margin-top: 10px; }
.bar { height: 4px; background: #e3e3e3; margin-top: 10px; }
.bar span { display: block; height: 100%; background: #1f4fd1; }
.route table { margin-top: 20px; }
.flags, .denied ul { list-style: none; padding: 0; margin: 0; }
.flags li, .denied li { padding: 12px 0; border-bottom: 1px solid #ddd; overflow-wrap: anywhere; }
.flags strong { margin-right: 12px; }
.text-note { display: block; color: #1f4fd1; font-size: 13px; }
.prose { max-width: 76ch; overflow-wrap: anywhere; }
.prose h1, .prose h2, .prose h3, .prose h4, .prose h5, .prose h6 { margin: 24px 0 12px; font-size: revert; letter-spacing: normal; }
.prose p, .prose ul, .prose ol, .prose pre { margin: 0 0 16px; }
code, pre { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
pre { overflow-x: auto; padding: 16px; border-left: 1px solid #171717; }
@media (max-width: 700px) { main { padding: 32px 20px; } .totals { flex-wrap: wrap; gap: 20px 32px; } section { overflow-x: auto; } }
</style>
</head>
<body><main>
<header><h1>Dispatch desk</h1><p class="day">${escape(plan.day)}</p>
<div class="totals"><div class="total"><strong>${escape(totals.orders)}</strong>Orders</div><div class="total"><strong>${escape(totals.planned)}</strong>Planned</div><div class="total held"><strong>${escape(totals.held)}</strong>Held</div><div class="total"><strong>${escape(totals.unassigned)}</strong>Unassigned</div></div></header>
<section><h2>Decisions needed before 08:30</h2><table><thead><tr><th>Order</th><th>Reason</th><th>Detail</th></tr></thead><tbody class="held">${holds}</tbody></table></section>
<section><h2>Routes</h2>${routes}</section>
<section><h2>Watch list</h2><ul class="flags">${flags}</ul></section>
${section('--brief', 'Agent brief')}
${section('--drafts', 'Customer drafts')}
${denylog}
</main></body>
</html>
`;
const out = options['--out'] ?? 'demo/index.html';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
