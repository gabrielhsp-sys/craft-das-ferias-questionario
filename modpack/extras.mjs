#!/usr/bin/env node
// Mods extras por cima do ATM9 No Frills, vindos do Modrinth.
//
//   node modpack/extras.mjs lock         resolve a versão Forge 1.20.1 de cada mod e grava url + sha512 em extras.json
//   node modpack/extras.mjs fetch        baixa para modpack/cache/extras/ e confere o sha512 de cada jar
//   node modpack/extras.mjs server --out <dir>   copia só os jars que o servidor precisa (side != client)
//
// extras.json fica no Git (versões fixas); os .jar ficam fora (modpack/cache/).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const EXTRAS_FILE = path.join(__dirname, 'extras.json');
export const DEFAULT_CACHE_DIR = path.join(__dirname, 'cache', 'extras');
const SIDES = new Set(['client', 'both']);
const MODRINTH = 'https://api.modrinth.com/v2';
const UA = 'craft-das-ferias-modpack/0.2 (build script)';

export function readExtras(file = EXTRAS_FILE) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || !Array.isArray(data.mods)) throw new Error(`${file}: campo "mods" ausente.`);
  for (const mod of data.mods) {
    if (!mod.slug || !SIDES.has(mod.side)) {
      throw new Error(`${file}: mod inválido ${JSON.stringify(mod.slug)} (side precisa ser client ou both).`);
    }
  }
  return data;
}

export function sha512File(filePath) {
  return crypto.createHash('sha512').update(fs.readFileSync(filePath)).digest('hex');
}

/** Jars que o servidor dedicado precisa: tudo menos os só-cliente. */
export function serverMods(data) {
  return data.mods.filter((m) => m.side !== 'client');
}

/** Caminho no cache de cada mod já travado; erro se algum não foi baixado ou não confere. */
export function resolveCachedJars(data, cacheDir = DEFAULT_CACHE_DIR, { verify = true } = {}) {
  return data.mods.map((mod) => {
    if (!mod.filename || !mod.sha512) {
      throw new Error(`Mod ${mod.slug} sem versão travada. Rode: node modpack/extras.mjs lock`);
    }
    const jar = path.join(cacheDir, mod.filename);
    if (!fs.existsSync(jar)) {
      throw new Error(`Falta ${mod.filename} no cache. Rode: node modpack/extras.mjs fetch`);
    }
    if (verify && sha512File(jar) !== mod.sha512) {
      throw new Error(`sha512 não confere para ${mod.filename}. Apague o arquivo e rode fetch de novo.`);
    }
    return { mod, jar };
  });
}

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${res.status} em ${url}`);
  return res.json();
}

export function selectModrinthVersion(versions, mod, loader, mc) {
  if (mod.pinVersion) {
    const pinned = versions.find((v) => v.version_number === mod.pinVersion);
    if (!pinned) {
      throw new Error(
        `${mod.slug}: pinVersion "${mod.pinVersion}" não encontrada no Modrinth (${loader} ${mc}).`
      );
    }
    return pinned;
  }
  const v = versions.find((x) => x.version_type === 'release') || versions[0];
  if (!v) throw new Error(`${mod.slug}: nenhuma versão ${loader} ${mc} no Modrinth.`);
  return v;
}

async function lock(data, file) {
  const mc = data.minecraft;
  const loader = data.loader;
  for (const mod of data.mods) {
    if (mod.source === 'direct') {
      if (!mod.url || !mod.sha512 || !mod.filename) {
        throw new Error(`${mod.slug}: mod direct precisa de filename, url e sha512 preenchidos.`);
      }
      console.log(`lock  ${mod.slug.padEnd(32)} ${mod.versionNumber || 'direct'} (direct)`);
      continue;
    }
    const q = new URLSearchParams({
      loaders: JSON.stringify([loader]),
      game_versions: JSON.stringify([mc])
    });
    const versions = await getJson(`${MODRINTH}/project/${mod.slug}/version?${q}`);
    const v = selectModrinthVersion(versions, mod, loader, mc);
    const f = v.files.find((x) => x.primary) || v.files[0];
    Object.assign(mod, {
      versionId: v.id,
      versionNumber: v.version_number,
      filename: f.filename,
      url: f.url,
      sha512: f.hashes.sha512,
      size: f.size
    });
    console.log(`lock  ${mod.slug.padEnd(32)} ${v.version_number}`);
  }
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

async function fetchAll(data, cacheDir) {
  fs.mkdirSync(cacheDir, { recursive: true });
  for (const mod of data.mods) {
    if (!mod.url || !mod.sha512) throw new Error(`${mod.slug} sem versão travada. Rode lock primeiro.`);
    const jar = path.join(cacheDir, mod.filename);
    if (fs.existsSync(jar) && sha512File(jar) === mod.sha512) {
      console.log(`ok    ${mod.filename}`);
      continue;
    }
    const res = await fetch(mod.url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`${res.status} ao baixar ${mod.url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    const got = crypto.createHash('sha512').update(buf).digest('hex');
    if (got !== mod.sha512) throw new Error(`sha512 não confere para ${mod.filename}; download descartado.`);
    const tmp = `${jar}.part`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, jar);
    console.log(`baix  ${mod.filename} (sha512 OK)`);
  }
}

function copyServer(data, cacheDir, outDir) {
  if (!outDir) throw new Error('Informe --out <pasta> para os jars do servidor.');
  const jars = resolveCachedJars({ ...data, mods: serverMods(data) }, cacheDir);
  fs.mkdirSync(outDir, { recursive: true });
  for (const { mod, jar } of jars) fs.copyFileSync(jar, path.join(outDir, mod.filename));
  console.log(`${jars.length} jars do servidor em ${outDir}`);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      args[argv[i].slice(2)] = argv[i + 1];
      i += 1;
    } else {
      args._.push(argv[i]);
    }
  }
  return args;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseArgs(process.argv.slice(2));
  const file = args.file ? path.resolve(args.file) : EXTRAS_FILE;
  const cacheDir = args.cache ? path.resolve(args.cache) : DEFAULT_CACHE_DIR;
  const cmd = args._[0];
  try {
    const data = readExtras(file);
    if (cmd === 'lock') await lock(data, file);
    else if (cmd === 'fetch') await fetchAll(data, cacheDir);
    else if (cmd === 'server') copyServer(data, cacheDir, args.out && path.resolve(args.out));
    else {
      console.log('Uso: node modpack/extras.mjs <lock|fetch|server --out <dir>> [--file extras.json] [--cache dir]');
      process.exit(cmd ? 1 : 0);
    }
  } catch (err) {
    console.error(`Erro: ${err.message}`);
    process.exit(1);
  }
}
