// The MATTER connector over stdio: node mcp/server.mjs
// An AI tool starts this as a child program and talks to it line by line (one JSON message per line, at most 256 KB a line).
// Only messages go to stdout. The data is read from this project's folder and re-read when it changes.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createConnector, lineReader } from '../lib/connector.mjs';

// MATTER_ROOT lets the tests point it at a stand-in project folder; normally it is this project.
const root = process.env.MATTER_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
// Finished code is written as files into a folder of ours in the temp folder; the answers give the commands that take them.
const connector = createConnector({ root, handover: 'files' });
const open = new Set();
const send = (text) => process.stdout.write(`${text}\n`);
const failure = (code, message) => JSON.stringify({ jsonrpc: '2.0', id: null, error: { code, message } });

process.stdout.on('error', () => process.exit(0)); // the other end went away

const lines = lineReader({
  onLine: (line) => {
    if (!line.trim()) return;
    // handleLine answers every line, also one that broke something; the catch is the last net and still says so instead of staying silent.
    const job = connector.handleLine(line).then((out) => { if (out) send(out); }).catch(() => send(failure(-32603, 'Something broke inside MATTER.'))).finally(() => open.delete(job));
    open.add(job);
  },
  onTooLong: () => send(failure(-32600, 'That line is longer than 262144 bytes. Send smaller messages.')),
});
process.stdin.on('data', (piece) => lines.push(piece));
// When the AI tool closes our input, finish what is running and leave.
process.stdin.on('end', () => { lines.end(); Promise.allSettled([...open]).then(() => process.exit(0)); });
