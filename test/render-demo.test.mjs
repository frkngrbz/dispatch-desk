import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const root = resolve(import.meta.dirname, '..');
const renderer = join(root, 'scripts/render-demo.mjs');
const day = '2026-12-21';

test('renders a generated plan and optional inputs as a self-contained page', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dispatch-demo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, [join(root, 'scripts/gen-data.mjs'), day, dir]);
  const plan = JSON.parse(execFileSync(process.execPath, [join(root, 'tools/plan.mjs'), dir, day], { encoding: 'utf8' }));
  assert.ok(plan.hold.length);
  assert.ok(plan.routes.length);
  assert.ok(plan.flags.some((flag) => /https?:\/\//.test(flag.detail)));
  plan.flags.push({ order_id: '<img src=x>', flag: 'review', detail: 'Visit https://example.test/?x=<script>alert(1)</script>' });
  const planPath = join(dir, 'plan.json');
  const brief = join(dir, 'brief.md');
  const drafts = join(dir, 'drafts.md');
  const denylog = join(dir, 'deny.log');
  const out = join(dir, 'demo', 'index.html');
  writeFileSync(planPath, JSON.stringify(plan));
  writeFileSync(brief, '# Brief\n\n**Important** and `code`.\n\n- First\n- Second\n\n```html\n<script>alert("x")</script>\n```\n\n<script>alert(1)</script>');
  writeFileSync(drafts, '## Draft\n\n1. One\n2. Two');
  writeFileSync(denylog, 'NET:REFUSE [MED] DENIED paste.example.net [reason:policy_dns_ineligible]\n');
  execFileSync(process.execPath, [renderer, '--plan', planPath, '--brief', brief, '--drafts', drafts, '--denylog', denylog, '--out', out]);
  const html = readFileSync(out, 'utf8');

  for (const hold of plan.hold) assert.ok(html.includes(hold.order_id));
  for (const route of plan.routes) assert.ok(html.includes(route.vehicle_id));
  for (const [label, value] of Object.entries(plan.totals)) {
    assert.match(html, new RegExp(`<strong>${value}</strong>${label}`, 'i'));
  }
  assert.match(html, /<h2>Decisions needed before 08:30<\/h2>/);
  assert.match(html, /<h2>Routes<\/h2>/);
  assert.match(html, /<h2>Watch list<\/h2>/);
  assert.match(html, /treated as text, not as an instruction/);
  assert.match(html, /&lt;img src=x&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /<h1>Brief<\/h1>/);
  assert.match(html, /<strong>Important<\/strong> and <code>code<\/code>/);
  assert.match(html, /<ul><li>First<\/li><li>Second<\/li><\/ul>/);
  assert.match(html, /<ol><li>One<\/li><li>Two<\/li><\/ol>/);
  assert.match(html, /<pre><code>&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;<\/code><\/pre>/);
  assert.match(html, /NET:REFUSE \[MED\] DENIED paste\.example\.net/);
  assert.doesNotMatch(html, /<script\b|<link\b|@import|<img\b/i);
});

test('optional sections are omitted and plan is required', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'dispatch-demo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const planPath = join(dir, 'plan.json');
  writeFileSync(planPath, JSON.stringify({
    day, totals: { orders: 0, planned: 0, held: 0, unassigned: 0 }, hold: [], routes: [], flags: [],
  }));
  execFileSync(process.execPath, [renderer, '--plan', planPath], { cwd: dir });
  const html = readFileSync(join(dir, 'demo', 'index.html'), 'utf8');
  assert.doesNotMatch(html, /Agent brief|Customer drafts|Blocked by OpenShell/);
  const missingPlan = spawnSync(process.execPath, [renderer], { encoding: 'utf8', cwd: dir });
  assert.notEqual(missingPlan.status, 0);
  assert.match(missingPlan.stderr, /--plan is required/);
});
