#!/usr/bin/env node
// CLI du runner QG (GitHub Actions) : fine couche au-dessus de lib.mjs.
// Usage : qg.mjs brief | connectors <agent> <job> | event <agent> <texte> | triage <fichier> | finish <ok|fail> [pr] [url] [aperçu] | next
//         | check-patch <fichier> | refuse <texte> | pr-body <fichier>
import { execFile } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { run } from './lib.mjs';

process.exitCode = await run(process.argv.slice(2), {
  env: process.env,
  fetchFn: fetch,
  fs: { readFileSync, writeFileSync, appendFileSync },
  execFile: promisify(execFile),
  log: (line) => console.log(line),
  now: Date.now,
});
