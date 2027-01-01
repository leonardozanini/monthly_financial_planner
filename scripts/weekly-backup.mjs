import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

let project = process.env.MEU_ESPACO_PROJECT_REF || '';
function requireProject() {
  if (!/^[a-z0-9]{20}$/.test(project)) throw Error('Defina MEU_ESPACO_PROJECT_REF com a referência do projeto.');
  return project;
}
const script = fileURLToPath(import.meta.url);
const configDir = path.join(process.env.LOCALAPPDATA || '', 'MeuEspacoBackups');
const configFile = path.join(configDir, 'config.dpapi');
const bundledPg = path.join(configDir, 'postgres-tools-17');
const limit = 256 * 1024 * 1024;

export function seal(payload, passphrase) {
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = scryptSync(passphrase, salt, 32);
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(payload), cipher.final()]);
    return Buffer.from(JSON.stringify({version:1, salt:salt.toString('base64'),
      iv:iv.toString('base64'), tag:cipher.getAuthTag().toString('base64'),
      ciphertext:ciphertext.toString('base64')}));
  } finally { key.fill(0); }
}

export function unseal(bytes, passphrase) {
  const envelope = JSON.parse(bytes.toString('utf8'));
  if (envelope.version !== 1) throw Error('Formato de backup desconhecido.');
  const key = scryptSync(passphrase, Buffer.from(envelope.salt,'base64'), 32);
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv,'base64'));
    decipher.setAuthTag(Buffer.from(envelope.tag,'base64'));
    return Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext,'base64')), decipher.final()]);
  } finally { key.fill(0); }
}

function runCommand(exe, args, options={}) {
  const result = spawnSync(exe, args, {windowsHide:true, maxBuffer:limit, ...options});
  if (result.error || result.status !== 0) throw Error('Falha ao executar ' + path.basename(exe) + '. Confira a instalação, conexão e permissões.');
  return result.stdout;
}

// DPAPI binds the local automation credentials to the current Windows user.
// The backup itself uses the separately chosen portable passphrase.
export function dpapi(bytes, protect) {
  if (process.platform !== 'win32') throw Error('A automação local requer Windows.');
  const method = protect ? 'Protect' : 'Unprotect';
  const command = "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); $r=[System.Security.Cryptography.ProtectedData]::" + method + "($b,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Write([Convert]::ToBase64String($r))";
  const out = runCommand('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],
    {input:bytes.toString('base64')});
  return Buffer.from(out.toString().trim(),'base64');
}

function connection(uri) {
  requireProject();
  const url = new URL(uri);
  const direct = url.hostname === 'db.' + project + '.supabase.co';
  const pooler = url.hostname.endsWith('.pooler.supabase.com') &&
    decodeURIComponent(url.username) === 'postgres.' + project;
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !(direct || pooler))
    throw Error('Use a conexão PostgreSQL do projeto Meu Espaço.');
  if (!url.password) throw Error('A conexão precisa incluir a senha do banco.');
  const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('PG')));
  return {...cleanEnv, PGHOST:url.hostname, PGPORT:url.port || '5432',
    PGUSER:decodeURIComponent(url.username), PGPASSWORD:decodeURIComponent(url.password),
    PGDATABASE:decodeURIComponent(url.pathname.slice(1)) || 'postgres',
    PGSSLMODE:'require', PGCONNECT_TIMEOUT:'20'};
}

function pgTool(config, name) {
  return config.pgBin ? path.join(config.pgBin, name + '.exe') : name + '.exe';
}

async function defaultPgBin() {
  try { await fs.access(path.join(bundledPg,'pg_dump.exe')); return bundledPg; }
  catch { return ''; }
}

function verifyArchive(config, archive) {
  runCommand(pgTool(config,'pg_restore'),['--list'],{input:archive});
}

async function loadConfig() {
  const config = JSON.parse(dpapi(await fs.readFile(configFile),false).toString('utf8'));
  project ||= config.project || '';
  requireProject();
  return config;
}

export async function makeBackup(config) {
  const env = connection(config.uri);
  const dump = pgTool(config,'pg_dump');
  const parts = {};
  const specs = {
    database:['--schema=public','--schema=app_private','--schema=app_security','--schema=auth']
  };
  for (const [name,args] of Object.entries(specs)) {
    const archive = runCommand(dump,['--format=custom','--no-owner',...args],{env});
    verifyArchive(config, archive);
    parts[name] = archive.toString('base64');
    archive.fill(0);
  }
  const payload = Buffer.from(JSON.stringify({format:1,project,createdAt:new Date().toISOString(),parts}));
  const encrypted = seal(payload,config.passphrase);
  const check = unseal(encrypted,config.passphrase);
  if (!check.equals(payload)) throw Error('Falha na verificação da criptografia.');
  check.fill(0); payload.fill(0);
  await fs.mkdir(config.directory,{recursive:true});
  const filename = 'meu-espaco-' + new Date().toISOString().replace(/[:.]/g,'-') + '.meubak';
  const target = path.join(config.directory,filename);
  await fs.writeFile(target,encrypted,{flag:'wx'});
  const verified = JSON.parse(unseal(await fs.readFile(target),config.passphrase).toString('utf8'));
  if (verified.project !== project) throw Error('Projeto inesperado no arquivo.');
  for (const part of Object.values(verified.parts)) verifyArchive(config,Buffer.from(part,'base64'));
  // Only prune files produced by this tool after the new backup has been checked.
  const files = (await fs.readdir(config.directory))
    .filter(n => /^meu-espaco-\d{4}-\d{2}-\d{2}T[\d-]+Z\.meubak$/.test(n)).sort().reverse();
  for (const old of files.slice(4)) await fs.unlink(path.join(config.directory,old));
  return target;
}

function secret(question) {
  if (!process.stdin.isTTY) throw Error('Execute em um terminal interativo.');
  process.stdout.write(question);
  return new Promise((resolve,reject) => {
    let value = '';
    const onData = chunk => {
      for (const char of chunk.toString()) {
        if (char === '\u0003') { finish(); reject(Error('Cancelado.')); return; }
        if (char === '\r' || char === '\n') { finish(); resolve(value); return; }
        if (char === '\u007f' || char === '\b') value = value.slice(0,-1);
        else value += char;
      }
    };
    const finish = () => { process.stdin.off('data',onData); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n'); };
    process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on('data',onData);
  });
}

async function prompt(question) {
  const rl = readline.createInterface({input:process.stdin,output:process.stdout});
  return await new Promise(resolve => rl.question(question,answer => {rl.close();resolve(answer.trim());}));
}

function scheduleTask() {
  // Encoded command contains paths only. No database or encryption secrets.
  const quote = s => "'" + s.replaceAll("'","''") + "'";
  const command = "$ErrorActionPreference='Stop'; $a=New-ScheduledTaskAction -Execute " + quote(process.execPath) +
    " -Argument " + quote('"' + script + '" run') +
    "; $t=New-ScheduledTaskTrigger -Weekly -DaysOfWeek Friday -At 19:00;" +
    " $s=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries;" +
    " if(Get-ScheduledTask -TaskName 'MeuEspacoBackupSemanal' -ErrorAction SilentlyContinue){throw 'Tarefa já existe'};" +
    " Register-ScheduledTask -TaskName 'MeuEspacoBackupSemanal' -Action $a -Trigger $t -Settings $s -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -RunLevel Limited | Out-Null";
  runCommand('powershell.exe',['-NoProfile','-NonInteractive','-Command',command]);
}

async function main() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) throw Error('Execute no Windows.');
  const action = process.argv[2];
  if (action === 'setup') {
    try { await fs.access(configFile); throw Error('Configuração já existe. Use run ou schedule.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const detected = await defaultPgBin();
    const pgBin = await prompt('Pasta do PostgreSQL (Enter para usar ' + (detected || 'PATH') + '): ') || detected;
    const config = {pgBin, project:requireProject()};
    const version = runCommand(pgTool(config,'pg_dump'),['--version']).toString();
    if (Number(version.match(/PostgreSQL\)?\s+(\d+)/)?.[1] || 0) < 17)
      throw Error('Instale as ferramentas PostgreSQL 17 ou superiores.');
    runCommand(pgTool(config,'pg_restore'),['--version']);
    config.uri = await secret('URI PostgreSQL do Supabase (oculta): ');
    connection(config.uri);
    config.passphrase = await secret('Frase secreta do backup (mínimo 16 caracteres): ');
    if (config.passphrase.length < 16 || config.passphrase !== await secret('Repita a frase secreta: '))
      throw Error('Frase secreta curta ou diferente.');
    config.directory = path.resolve(await prompt('Pasta de destino (Enter para pasta local protegida): ') ||
      path.join(configDir,'backups'));
    await fs.mkdir(configDir,{recursive:true});
    const target = await makeBackup(config);
    await fs.writeFile(configFile,dpapi(Buffer.from(JSON.stringify(config)),true),{flag:'wx'});
    console.log('Primeiro backup criado e verificado:',target);
    console.log('Guarde a frase secreta em um gerenciador de senhas.');
    const answer = await prompt('Agendar toda sexta-feira às 19h? [s/N] ');
    if (answer.toLowerCase() === 's') {scheduleTask();console.log('Agendamento criado.');}
  } else if (action === 'run') {
    try {
      const target = await makeBackup(await loadConfig());
      await fs.appendFile(path.join(configDir,'status.log'),new Date().toISOString() + ' OK\n');
      console.log('Backup verificado:',target);
    } catch (error) {
      try { await fs.appendFile(path.join(configDir,'status.log'),new Date().toISOString() + ' FALHA\n'); } catch {}
      throw error;
    }
  } else if (action === 'schedule') {
    await loadConfig(); scheduleTask(); console.log('Agendamento criado.');
  } else if ((action === 'verify' || action === 'extract') && process.argv[3]) {
    if (!project) { try { await loadConfig(); } catch { requireProject(); } }
    requireProject();
    const passphrase = await secret('Frase secreta do backup: ');
    const data = JSON.parse(unseal(await fs.readFile(process.argv[3]),passphrase).toString('utf8'));
    if (data.format !== 1 || data.project !== project ||
        typeof data.parts?.database !== 'string')
      throw Error('Formato ou projeto inesperado.');
    if (action === 'extract') {
      if (!process.argv[4]) throw Error('Informe uma pasta vazia para extração.');
      const directory = path.resolve(process.argv[4]);
      await fs.mkdir(directory,{recursive:true});
      if ((await fs.readdir(directory)).length) throw Error('A pasta de extração precisa estar vazia.');
      for (const name of ['database'])
        await fs.writeFile(path.join(directory,name+'.dump'),Buffer.from(data.parts[name],'base64'),{flag:'wx'});
      console.log('Arquivos SQL binários extraídos em:',directory,'Proteja e remova-os após o uso.');
    } else {
      const config = {pgBin:process.env.PG_BIN || await defaultPgBin()};
      for (const name of ['database']) verifyArchive(config,Buffer.from(data.parts[name],'base64'));
      console.log('Criptografia e índices dos arquivos PostgreSQL verificados.');
    }
  } else throw Error('Use setup, run, schedule, verify <arquivo> ou extract <arquivo> <pasta>.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === script) {
  main().catch(error => {console.error(error.message);process.exitCode=1;});
}
