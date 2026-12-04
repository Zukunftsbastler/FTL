import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const out  = resolve(root, 'node_modules/.cache/ftl-autoplay.mjs');
mkdirSync(resolve(root, 'node_modules/.cache'), { recursive: true });

execFileSync(resolve(root, 'node_modules/.bin/rolldown'), [
  resolve(root, 'tools/autoplay.ts'),
  '--platform=node',
  '--format=esm',
  '--file', out,
], { stdio: 'inherit' });

execFileSync(process.execPath, [out, ...process.argv.slice(2)], { stdio: 'inherit' });
