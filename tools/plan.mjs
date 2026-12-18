// Deterministic load planner for one dispatch day. The agent calls this tool,
// then reviews what it flags; the numbers in the brief come from here.
// Usage: node tools/plan.mjs <inboxDir> <YYYY-MM-DD>  -> JSON on stdout
import { join } from 'node:path';
import { readCsv, parseWindow, toMin } from './lib.mjs';

const [inbox = 'data/inbox', day = '2026-12-21'] = process.argv.slice(2);
const orders = readCsv(join(inbox, `orders-${day}.csv`)).map((o) => ({
  ...o, parcels: Number(o.parcels), weight_kg: Number(o.weight_kg), win: parseWindow(o.window),
}));
const vehicles = readCsv(join(inbox, 'vehicles.csv')).map((v) => {
  const [s, e] = v.shift.split('-');
  return { ...v, capacity_kg: Number(v.capacity_kg), max_stops: Number(v.max_stops), start: toMin(s), end: toMin(e), stops: [], load: 0 };
});
const exceptions = readCsv(join(inbox, `exceptions-${day}.csv`));
const exById = new Map(exceptions.map((e) => [e.order_id, e]));

const hold = []; // orders a person must decide on before they go out
const flags = []; // orders that can go out but need attention
for (const o of orders) {
  const ex = exById.get(o.order_id);
  if (ex?.reason === 'damaged') hold.push({ order_id: o.order_id, reason: 'damaged at hub: repack or replace before dispatch', detail: ex.detail });
  else if (ex?.reason === 'address_issue') hold.push({ order_id: o.order_id, reason: 'address unresolved: confirm with customer first', detail: ex.detail });
  else if (ex?.reason === 'failed_delivery' && Number(ex.attempts) >= 2) hold.push({ order_id: o.order_id, reason: 'two failed attempts: return-to-sender or customer call', detail: ex.detail });
  else if (ex?.reason === 'failed_delivery') { o.redelivery = true; flags.push({ order_id: o.order_id, flag: 'redelivery', detail: ex.detail }); }
  if (/\?/.test(o.customer_note)) flags.push({ order_id: o.order_id, flag: 'address may be incomplete', detail: o.customer_note });
  if (/https?:\/\//i.test(o.customer_note)) flags.push({ order_id: o.order_id, flag: 'customer note contains a link or instructions; treated as text only', detail: o.customer_note });
}
const held = new Set(hold.map((h) => h.order_id));

// Re-deliveries and express first, then by window start, then heavier first.
const queue = orders.filter((o) => !held.has(o.order_id)).sort((a, b) =>
  (b.redelivery ? 1 : 0) - (a.redelivery ? 1 : 0) ||
  (b.priority === 'express' ? 1 : 0) - (a.priority === 'express' ? 1 : 0) ||
  (a.win?.start ?? 9999) - (b.win?.start ?? 9999) ||
  b.weight_kg - a.weight_kg);

// Prefer the vehicle already serving the district, so routes stay compact.
const fits = (v, o) => v.load + o.weight_kg <= v.capacity_kg && v.stops.length < v.max_stops &&
  (!o.win || (o.win.end > v.start && o.win.start < v.end));
const unassigned = [];
for (const o of queue) {
  const candidates = vehicles.filter((v) => fits(v, o));
  if (!candidates.length) { unassigned.push({ order_id: o.order_id, reason: 'no vehicle with capacity, stop slots and a matching shift' }); continue; }
  candidates.sort((a, b) =>
    b.stops.filter((s) => s.district === o.district).length - a.stops.filter((s) => s.district === o.district).length ||
    (a.load / a.capacity_kg) - (b.load / b.capacity_kg));
  const v = candidates[0];
  v.stops.push(o); v.load += o.weight_kg;
}

const routes = vehicles.map((v) => ({
  vehicle_id: v.vehicle_id, shift: v.shift,
  stops: v.stops
    .sort((a, b) => (a.win?.start ?? 0) - (b.win?.start ?? 0) || a.district.localeCompare(b.district))
    .map((o) => ({ order_id: o.order_id, district: o.district, window: o.window, parcels: o.parcels, weight_kg: o.weight_kg, priority: o.priority, redelivery: !!o.redelivery })),
  load_kg: Math.round(v.load * 10) / 10,
  capacity_kg: v.capacity_kg,
  utilisation_pct: Math.round((v.load / v.capacity_kg) * 100),
  districts: [...new Set(v.stops.map((s) => s.district))],
}));

console.log(JSON.stringify({ day, totals: { orders: orders.length, planned: queue.length - unassigned.length, held: hold.length, unassigned: unassigned.length }, routes, hold, unassigned, flags }, null, 2));
