// Checks a plan JSON (stdin) against the inbox: every order is planned, held or
// listed as unassigned exactly once, and no vehicle breaks capacity or stop limits.
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { readCsv } from './lib.mjs';

const [inbox = 'data/inbox'] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(0, 'utf8'));
const orders = readCsv(join(inbox, `orders-${plan.day}.csv`));
const vehicles = new Map(readCsv(join(inbox, 'vehicles.csv')).map((v) => [v.vehicle_id, v]));
const seen = new Map();
const note = (id, where) => seen.set(id, [...(seen.get(id) ?? []), where]);
const problems = [];
for (const r of plan.routes) {
  const v = vehicles.get(r.vehicle_id);
  if (r.load_kg > Number(v.capacity_kg)) problems.push(`${r.vehicle_id} over capacity: ${r.load_kg} > ${v.capacity_kg} kg`);
  if (r.stops.length > Number(v.max_stops)) problems.push(`${r.vehicle_id} has ${r.stops.length} stops, limit ${v.max_stops}`);
  r.stops.forEach((s) => note(s.order_id, r.vehicle_id));
}
plan.hold.forEach((h) => note(h.order_id, 'hold'));
plan.unassigned.forEach((u) => note(u.order_id, 'unassigned'));
for (const o of orders) {
  const w = seen.get(o.order_id) ?? [];
  if (w.length !== 1) problems.push(`${o.order_id} appears ${w.length} times (${w.join(', ') || 'nowhere'})`);
}
if (problems.length) { console.log(`PLAN CHECK FAILED\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(`PLAN CHECK OK: ${orders.length} orders accounted for, all vehicles within limits`);
