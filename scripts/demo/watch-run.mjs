#!/usr/bin/env node
// Runs one OpenClaw agent turn, then prints the tool calls from its trajectory and the reply.
// Used for the demo recording. Usage:
//   node scripts/demo/watch-run.mjs "Run the dispatch desk for 2026-12-21."
// Set OPENCLAW="openclaw --profile <name>" to use a named profile, SESSION_ID to continue a session.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const prompt = process.argv[2] ?? 'Run the dispatch desk for 2026-12-21.';
const [bin, ...base] = (process.env.OPENCLAW ?? 'openclaw').split(/\s+/);
const sid = process.env.SESSION_ID ?? `desk-${Date.now()}`;
const key = `agent:main:explicit:${sid}`;
const tty = process.stdout.isTTY;
const width = Math.min(process.stdout.columns || 110, 120);
const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = (s) => c('2', s), bold = (s) => c('1', s), red = (s) => c('31', s);
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;?<>]*[a-zA-Z~]/g, '');
const mmss = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `+${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const run = (args) => execFileSync(bin, [...base, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

const listSessions = () => JSON.parse(run(['sessions', '--json', '--limit', '20'])).sessions;
let resumed = false;
try { resumed = listSessions().some((x) => x.key === key); } catch {}
console.log(`${dim('prompt')}  ${bold(prompt)}`);
const started = Date.now();
const d = new Date(started);
const startOfDay = (d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds() - 1) * 1000;
let reply = '';
const agent = spawn(bin, [...base, 'agent', '--local', '--session-id', sid, '--timeout', '800', '-m', prompt], {
  stdio: ['ignore', 'pipe', 'ignore'],
});
agent.stdout.on('data', (d) => (reply += d));
const timer = tty
  ? setInterval(() => process.stdout.write(`\r${dim(`${mmss(Date.now() - started)}  agent working in the OpenShell sandbox…`)}`), 1000)
  : null;
const code = await new Promise((r) => agent.on('close', r));
if (timer) {
  clearInterval(timer);
  process.stdout.write('\r\x1b[2K');
}

// The trajectory has one line per event: "<HH:MM:SSZ> <event> <session> <details>".
const events = stripAnsi(run(['sessions', 'tail', '--session-key', key, '--tail', '200']))
  .split('\n')
  .map((l) => l.match(/^(\d\d):(\d\d):(\d\d)Z\s+(\S+)\s+\S+\s+(.*)$/))
  .filter(Boolean)
  .map(([, h, m, s, event, rest]) => ({ t: (+h * 3600 + +m * 60 + +s) * 1000, event, rest }))
  // A reused session id keeps earlier turns in the trajectory: show this turn only.
  .filter((e) => e.t >= startOfDay);
const t0 = events[0]?.t ?? 0;
console.log(dim('what the agent did'));
for (const { t, event, rest } of events) {
  const at = dim(mmss(t - t0).padEnd(6));
  if (event === 'tool.call') {
    const sp = rest.indexOf(' ');
    const tool = sp < 0 ? rest : rest.slice(0, sp);
    let args = {};
    try { args = JSON.parse(rest.slice(sp + 1)); } catch {}
    console.log(`${at} ${bold(tool.padEnd(13))} ${args.title ?? args.name ?? args.path ?? ''}`);
    if (args.command) console.log(`${' '.repeat(21)}${dim(clip('$ ' + args.command.split('\n')[0], width - 21))}`);
  } else if (event === 'tool.result') {
    const status = rest.split(' ').pop();
    if (status !== 'ok') console.log(`${' '.repeat(21)}${red('tool ' + status)}`);
  } else if (event === 'session.ended') {
    console.log(`${at} ${dim('ended: ' + rest)}`);
  }
}
try {
  const s = listSessions().find((x) => x.key === key);
  // Token counts are per session, so they are shown only for a fresh session.
  const usage = !resumed ? `, ${s.inputTokens.toLocaleString('en-US')} tokens in, ${s.outputTokens.toLocaleString('en-US')} out` : '';
  if (s) console.log(dim(`${s.modelProvider}/${s.model}${usage}, ${mmss(Date.now() - started).slice(1)} wall clock`));
} catch {}
const text = stripAnsi(reply)
  .split('\n')
  .filter((l) => !/^\s*\[[\w/.-]+\]/.test(l) && !/^\s*```\w*\s*$/.test(l))
  .join('\n')
  .replace(/\*\*/g, '')
  .trim();
// REPLY_FILE=path saves the reply there instead of printing it, so a recording can show it on a clean screen.
if (process.env.REPLY_FILE) writeFileSync(process.env.REPLY_FILE, text + '\n');
else console.log('\n' + text);
process.exitCode = code ?? 1;
