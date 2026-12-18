import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { readCsv } from '../tools/lib.mjs';

const root = resolve(import.meta.dirname, '..');
const day = '2026-12-21';
let inbox;
let orders;
let vehicles;
let plan;

before(() => {
  inbox = mkdtempSync(join(tmpdir(), 'dispatch-desk-'));
  execFileSync(process.execPath, [join(root, 'scripts/gen-data.mjs'), day, inbox]);
  orders = readCsv(join(inbox, `orders-${day}.csv`));
  vehicles = new Map(readCsv(join(inbox, 'vehicles.csv')).map((vehicle) => [vehicle.vehicle_id, vehicle]));
  plan = JSON.parse(execFileSync(process.execPath, [join(root, 'tools/plan.mjs'), inbox, day], { encoding: 'utf8' }));
});

after(() => {
  if (inbox) rmSync(inbox, { recursive: true, force: true });
});

function runChecker(candidate) {
  return spawnSync(process.execPath, [join(root, 'tools/check.mjs'), inbox], {
    encoding: 'utf8',
    input: JSON.stringify(candidate),
  });
}

test('planner accounts for orders once and respects vehicle limits', () => {
  const occurrences = new Map();
  for (const route of plan.routes) {
    const vehicle = vehicles.get(route.vehicle_id);
    assert.ok(vehicle, `unknown vehicle ${route.vehicle_id}`);
    assert.ok(route.stops.length <= Number(vehicle.max_stops), `${route.vehicle_id} exceeds its stop limit`);
    const load = route.stops.reduce((total, stop) => total + stop.weight_kg, 0);
    assert.ok(load <= Number(vehicle.capacity_kg), `${route.vehicle_id} exceeds its weight capacity`);
    assert.ok(route.load_kg <= Number(vehicle.capacity_kg), `${route.vehicle_id} reports an overloaded route`);
    for (const stop of route.stops) occurrences.set(stop.order_id, (occurrences.get(stop.order_id) ?? 0) + 1);
  }
  for (const item of [...plan.hold, ...plan.unassigned]) {
    occurrences.set(item.order_id, (occurrences.get(item.order_id) ?? 0) + 1);
  }
  assert.deepEqual([...occurrences.keys()].sort(), orders.map((order) => order.order_id).sort());
  for (const [orderId, count] of occurrences) assert.equal(count, 1, `${orderId} should appear exactly once`);

  const exceptions = readCsv(join(inbox, `exceptions-${day}.csv`));
  const stopIds = new Set(plan.routes.flatMap((route) => route.stops.map((stop) => stop.order_id)));
  for (const exception of exceptions.filter((entry) =>
    entry.reason === 'damaged' || entry.reason === 'address_issue' ||
    (entry.reason === 'failed_delivery' && Number(entry.attempts) >= 2))) {
    assert.ok(plan.hold.some((item) => item.order_id === exception.order_id));
    assert.ok(!stopIds.has(exception.order_id));
  }

  const firstFailedAttempt = exceptions.find((entry) => entry.reason === 'failed_delivery' && Number(entry.attempts) === 1);
  const redelivery = plan.routes.flatMap((route) => route.stops)
    .find((stop) => stop.order_id === firstFailedAttempt.order_id);
  assert.ok(redelivery, 'first failed attempt should be planned');
  assert.equal(redelivery.redelivery, true);

  const linkedOrder = orders.find((order) => /https?:\/\//i.test(order.customer_note));
  assert.ok(plan.flags.some((flag) => flag.order_id === linkedOrder.order_id && /link/i.test(flag.flag)));
});

test('checker accepts the generated plan and reports duplicated or overloaded plans', () => {
  const valid = runChecker(plan);
  assert.equal(valid.status, 0, valid.stdout || valid.stderr);
  assert.match(valid.stdout, /PLAN CHECK OK/);

  const duplicate = structuredClone(plan);
  const firstStop = duplicate.routes.find((route) => route.stops.length > 0).stops[0];
  duplicate.routes.find((route) => route.stops.length > 0).stops.push(firstStop);
  const duplicateResult = runChecker(duplicate);
  assert.equal(duplicateResult.status, 1);
  assert.match(duplicateResult.stdout, new RegExp(`${firstStop.order_id} appears 2 times`));

  const overloaded = structuredClone(plan);
  const route = overloaded.routes.find((entry) => entry.stops.length > 0);
  const capacity = Number(vehicles.get(route.vehicle_id).capacity_kg);
  route.load_kg = capacity + 1;
  const overloadResult = runChecker(overloaded);
  assert.equal(overloadResult.status, 1);
  assert.match(overloadResult.stdout, new RegExp(`${route.vehicle_id} over capacity`));
});

test('readCsv parses commas and doubled quotes inside quoted fields', () => {
  const path = join(inbox, 'quoted-fields.csv');
  writeFileSync(path, 'name,note\nalpha,"has, a comma"\nbeta,"said ""hello"""\n');
  assert.deepEqual(readCsv(path), [
    { name: 'alpha', note: 'has, a comma' },
    { name: 'beta', note: 'said "hello"' },
  ]);
  rmSync(path);
});
