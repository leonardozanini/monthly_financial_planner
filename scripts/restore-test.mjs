import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { unseal } from './weekly-backup.mjs';

const project = process.env.MEU_ESPACO_PROJECT_REF || '';
const bin = process.env.PG_BIN || path.join(process.env.ProgramFiles || 'C:\\Program Files', 'PostgreSQL', '17', 'bin');
const backupDir = process.env.MEU_ESPACO_BACKUP_DIR || path.join(process.env.LOCALAPPDATA || '', 'MeuEspacoBackups', 'backups');
const identifier = /^[a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]*$/;

// Count COPY rows without printing any values from the archive.
export function copyCounts(sql) {
  const counts = new Map();
  let current = null;
  for (const line of sql.split(/\r?\n/)) {
    if (current !== null) {
      if (line === '\\.') current = null;
      else counts.set(current, counts.get(current) + 1);
      continue;
    }
    const match = /^COPY ([a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]*) \(.*\) FROM stdin;$/.exec(line);
    if (match) {
      current = match[1];
      if (!identifier.test(current) || counts.has(current)) throw Error('Bloco COPY inesperado.');
      counts.set(current, 0);
    }
  }
  if (current !== null || !counts.size) throw Error('Não foi possível contar os registros do arquivo.');
  return counts;
}

export function dataOnlyPolicyFilter(list) {
  return list.split(/\r?\n/).filter(line =>
    !/^\d+;\s+\d+\s+\d+\s+(POLICY|ROW SECURITY)\s/.test(line) &&
    !/^\d+;\s+\d+\s+\d+\s+SCHEMA - public\s/.test(line)
  ).join('\n');
}

// Compare complete rows independent of their physical order.
export function copyDigests(sql) {
  const result = new Map();
  let name = null, rows = [];
  for (const line of sql.split(/\r?\n/)) {
    if (name !== null) {
      if (line === '\\.') {
        const hash = createHash('sha256');
        for (const row of rows.sort()) hash.update(row, 'utf8').update('\\n');
        result.set(name, hash.digest('hex'));
        name = null;
        rows = [];
      } else rows.push(line);
      continue;
    }
    const match = /^COPY ([a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]*) \(.*\) FROM stdin;$/.exec(line);
    if (match) {
      name = match[1];
      if (result.has(name)) throw Error('Bloco COPY inesperado.');
    }
  }
  if (name !== null || !result.size) throw Error('Não foi possível comparar os dados.');
  return result;
}

function command(name, args, { input, env } = {}) {
  const result = spawnSync(path.join(bin, name + '.exe'), args, {
    input, env, windowsHide: true, maxBuffer: 256 * 1024 * 1024
  });
  if (result.error || result.status !== 0) {
    // PostgreSQL errors may contain private row values. Never forward stderr.
    const stderr = result.stderr?.toString('utf8') || '';
    const reason = /password authentication failed|no password supplied/i.test(stderr)
      ? 'Senha local recusada.'
      : /connection refused|could not connect|timeout expired/i.test(stderr)
        ? 'Servidor local indisponível.'
        : /does not exist|not found|undefined/i.test(stderr)
          ? 'Uma dependência do esquema está ausente.'
          : 'Verifique a compatibilidade do esquema e as ferramentas locais.';
    throw Error('Falha em ' + name + '. ' + reason);
  }
  return result.stdout;
}

function readSecret(question) {
  if (!process.stdin.isTTY) throw Error('Execute em um terminal interativo.');
  process.stdout.write(question);
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
    };
    const onData = chunk => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\u0003') { finish(); reject(Error('Teste cancelado.')); return; }
        if (char === '\r' || char === '\n') { finish(); resolve(value); return; }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', onData);
  });
}

async function main() {
  if (process.platform !== 'win32') throw Error('Execute este teste no Windows.');
  if (!/^[a-z0-9]{20}$/.test(project)) throw Error('Defina MEU_ESPACO_PROJECT_REF com a referência do projeto.');
  const password = process.env.MEU_RESTORE_LOCAL_PASSWORD ||
    await readSecret('Senha do usuário postgres LOCAL (oculta): ');
  const phrase = process.env.MEU_RESTORE_BACKUP_PHRASE ||
    await readSecret('Frase secreta do backup (oculta): ');
  if (!password || !phrase) throw Error('As duas entradas são necessárias.');
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => !/^PG/i.test(key) && !/^MEU_RESTORE_/i.test(key)));
  Object.assign(env, { PGHOST: '127.0.0.1', PGPORT: '55432', PGUSER: 'postgres',
    PGPASSWORD: password, PGDATABASE: 'postgres', PGCONNECT_TIMEOUT: '5', PGSSLMODE: 'disable' });
  const files = (await fs.readdir(backupDir))
    .filter(name => /^meu-espaco-\d{4}-\d{2}-\d{2}T[\d-]+Z\.meubak$/.test(name)).sort();
  if (!files.length) throw Error('Nenhuma cópia encontrada na pasta padrão.');
  const payload = JSON.parse(unseal(await fs.readFile(path.join(backupDir, files.at(-1))), phrase));
  if (payload.format !== 1 || payload.project !== project || typeof payload.parts?.database !== 'string')
    throw Error('O backup não pertence ao projeto esperado.');
  const archive = Buffer.from(payload.parts.database, 'base64');
  const list = command('pg_restore', ['--list'], { input: archive, env }).toString('utf8');
  const data = command('pg_restore', ['--data-only', '--file=-'], { input: archive, env });
  const expected = copyCounts(data.toString('utf8'));
  const expectedDigests = copyDigests(data.toString('utf8'));
  data.fill(0);
  const db = 'meu_espaco_restore_test_' + randomBytes(8).toString('hex');
  let created = false, temp;
  try {
    temp = await fs.mkdtemp(path.join(os.tmpdir(), 'meu-espaco-restore-'));
    const listPath = path.join(temp, 'archive.list');
    await fs.writeFile(listPath, dataOnlyPolicyFilter(list), 'utf8');
    command('createdb', ['--maintenance-db=postgres', '--template=template0', db], { env });
    created = true;
    console.log('Banco temporário criado em 127.0.0.1:55432. Restaurando...');
    command('pg_restore', ['--dbname=' + db, '--no-owner', '--no-acl', '--single-transaction',
      '--exit-on-error', '--use-list=' + listPath], { input: archive, env });
    const queries = [...expected.keys()].map(name =>
      "SELECT '" + name + "' AS name, count(*)::text AS count FROM " + name);
    const sql = "SELECT coalesce(json_agg(row_to_json(t)), '[]'::json) FROM (" +
      queries.join(' UNION ALL ') + ') t';
    const rows = JSON.parse(command('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1',
      '--dbname=' + db, '--command=' + sql], { env }).toString('utf8').trim());
    const actual = new Map(rows.map(row => [row.name, Number(row.count)]));
    const mismatches = [...expected].filter(([name, count]) => actual.get(name) !== count);
    if (mismatches.length) throw Error('As contagens restauradas não coincidem com o backup.');
    const restored = command('pg_dump', ['--dbname=' + db, '--data-only', '--no-owner', '--no-acl',
      '--schema=public', '--schema=app_private', '--schema=app_security', '--schema=auth'], { env });
    const restoredDigests = copyDigests(restored.toString('utf8'));
    restored.fill(0);
    if (expectedDigests.size !== restoredDigests.size ||
        [...expectedDigests].some(([name, digest]) => restoredDigests.get(name) !== digest))
      throw Error('O conteúdo restaurado difere do backup.');
    console.log('Recuperação validada: ' + expected.size + ' tabelas com contagens e conteúdo iguais.');
    console.log('Políticas e permissões do Supabase não foram testadas neste ambiente.');
  } finally {
    archive.fill(0);
    if (created) {
      try {
        command('dropdb', ['--maintenance-db=postgres', '--if-exists', db], { env });
        console.log('Banco temporário removido.');
      } catch {
        console.error('Não foi possível remover o banco temporário: ' + db);
        process.exitCode = 1;
      }
    }
    if (temp) await fs.rm(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.code ? 'Falha ao acessar um arquivo local.' :
      error.message.includes('Unsupported state') ? 'Frase secreta incorreta ou backup inválido.' : error.message);
    process.exitCode = 1;
  });
}
