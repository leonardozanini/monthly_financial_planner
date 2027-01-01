import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tests = readdirSync(path.join(root, 'tests'))
  .filter(name => name.endsWith('.test.js'))
  .sort().map(name => path.join(root, 'tests', name));
if (!tests.length) throw Error('Nenhum teste encontrado.');
const result = spawnSync(process.execPath, ['--test', ...tests], { cwd: root, stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
