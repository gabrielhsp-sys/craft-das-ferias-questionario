#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { readExtras, resolveCachedJars, sha512File, DEFAULT_CACHE_DIR, EXTRAS_FILE } from './extras.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

// Resolve adm-zip from local node_modules or ../launcher/node_modules
function loadAdmZip() {
  const candidates = [
    'adm-zip',
    path.resolve(__dirname, '..', 'launcher', 'node_modules', 'adm-zip')
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // try next
    }
  }
  throw new Error(
    'Dependência "adm-zip" não encontrada. Rode `npm install` dentro de `launcher/` primeiro.'
  );
}

const INCLUDED_SOURCE_DIRS = [
  'mods',
  'config',
  'kubejs',
  'defaultconfigs',
  'packmenu',
  'resourcepacks',
  'shaderpacks'
];
const EXCLUDED_TOP_NAMES = new Set([
  'saves',
  'screenshots',
  'journeymap',
  'xaero',
  'logs',
  'crash-reports',
  'runtime',
  'versions',
  'libraries',
  'assets',
  '.craft-state.json'
]);

function walkFiles(baseDir, currentDir = baseDir, out = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const abs = path.join(currentDir, entry.name);
    const rel = path.relative(baseDir, abs).split(path.sep).join('/');
    if (entry.isDirectory()) {
      walkFiles(baseDir, abs, out);
    } else if (entry.isFile()) {
      out.push({ abs, rel });
    }
  }
  return out;
}

function hashFileSha256Sync(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex').toLowerCase();
}

/**
 * Packages a prepared ATM 9 - No Frills instance + overrides into a .zip bundle
 * and writes manifest.json with exact bundleSha256 and bundleSize.
 *
 * @param {object} options
 * @param {string} options.sourceDir
 * @param {string} [options.overridesDir]
 * @param {string} [options.outDir]
 * @param {string} [options.packVersion='0.2.0']
 * @param {string} [options.mcVersion='1.20.1']
 * @param {string} [options.forgeVersion='47.4.0']
 * @param {string} [options.minLauncherVersion='']
 * @param {string} [options.serverAddress='']
 * @param {string} [options.azureClientId='']
 * @param {string} [options.bundleUrl]
 * @param {boolean} [options.localUrl=false]
 * @param {boolean} [options.extras=false]  inclui os mods de extras.json (do cache, sha512 conferido)
 * @param {string} [options.extrasFile]
 * @param {string} [options.extrasCacheDir]
 */
export function buildBundle(options = {}) {
  const {
    sourceDir,
    overridesDir = path.join(__dirname, 'overrides'),
    outDir = path.join(__dirname, 'out'),
    packVersion = '0.2.0',
    mcVersion = '1.20.1',
    forgeVersion = '47.4.0',
    minLauncherVersion = '',
    serverAddress = '',
    azureClientId = '',
    bundleUrl,
    localUrl = false,
    extras = false,
    extrasFile = EXTRAS_FILE,
    extrasCacheDir = DEFAULT_CACHE_DIR
  } = options;

  if (!sourceDir || typeof sourceDir !== 'string') {
    throw new Error('Informe a pasta de origem com --source <pasta-da-instancia>.');
  }

  const resolvedSource = path.resolve(sourceDir);
  if (!fs.existsSync(resolvedSource) || !fs.statSync(resolvedSource).isDirectory()) {
    throw new Error(`Pasta de origem não encontrada ou inválida: ${resolvedSource}`);
  }

  // Collect files in a map keyed by posix relative zip path so overrides cleanly replace source files.
  const fileMap = new Map();

  let foundAnyManaged = false;
  for (const dirName of INCLUDED_SOURCE_DIRS) {
    const dirPath = path.join(resolvedSource, dirName);
    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
      continue;
    }
    foundAnyManaged = true;
    const files = walkFiles(resolvedSource, dirPath);
    for (const file of files) {
      fileMap.set(file.rel, file.abs);
    }
  }

  if (!foundAnyManaged) {
    throw new Error(
      `A pasta de origem (${resolvedSource}) não contém nenhum diretório gerenciado (${INCLUDED_SOURCE_DIRS.join(', ')}).`
    );
  }

  // Mods extras (Modrinth, travados em extras.json) entram em mods/ ao lado dos do pack.
  let extrasCount = 0;
  if (extras) {
    const extrasData = readExtras(extrasFile);
    const existing = new Map();
    for (const rel of fileMap.keys()) {
      if (rel.startsWith('mods/')) existing.set(rel.slice(5).toLowerCase(), rel);
    }
    if (Array.isArray(extrasData.removePrefixes)) {
      for (const rawPrefix of extrasData.removePrefixes) {
        const prefix = String(rawPrefix || '').toLowerCase();
        if (!prefix) continue;
        for (const [lowerName, rel] of existing.entries()) {
          if (lowerName.startsWith(prefix) && lowerName.endsWith('.jar')) {
            fileMap.delete(rel);
            existing.delete(lowerName);
          }
        }
      }
    }
    for (const { mod, jar } of resolveCachedJars(extrasData, extrasCacheDir)) {
      if (mod.replacesPrefix) {
        const prefix = mod.replacesPrefix.toLowerCase();
        for (const [lowerName, rel] of existing.entries()) {
          if (lowerName.startsWith(prefix) && lowerName.endsWith('.jar')) {
            fileMap.delete(rel);
            existing.delete(lowerName);
          }
        }
      }
      const sameName = existing.get(mod.filename.toLowerCase());
      if (sameName) {
        // Mesmo arquivo já na origem: aceita só se for byte a byte o travado.
        if (sha512File(fileMap.get(sameName)) !== mod.sha512) {
          throw new Error(`Extra ${mod.filename} já existe em mods/ da origem com outro conteúdo.`);
        }
        fileMap.delete(sameName);
      }
      fileMap.set(`mods/${mod.filename}`, jar);
      extrasCount += 1;
    }
  }

  // Overlay overrides directory (options.txt, config tweaks, etc.)
  if (overridesDir && fs.existsSync(overridesDir) && fs.statSync(overridesDir).isDirectory()) {
    const overrideFiles = walkFiles(overridesDir, overridesDir);
    for (const file of overrideFiles) {
      const top = file.rel.split('/')[0];
      if (EXCLUDED_TOP_NAMES.has(top)) {
        continue;
      }
      fileMap.set(file.rel, file.abs);
    }
  }

  fs.mkdirSync(outDir, { recursive: true });

  const AdmZip = loadAdmZip();
  const zip = new AdmZip();

  const sortedPaths = Array.from(fileMap.keys()).sort((a, b) => a.localeCompare(b));
  for (const relPath of sortedPaths) {
    const absPath = fileMap.get(relPath);
    const data = fs.readFileSync(absPath);
    zip.addFile(relPath, data);
  }

  const bundleFilename = `atm9nf-bundle-${packVersion}.zip`;
  const bundlePath = path.resolve(outDir, bundleFilename);
  zip.writeZip(bundlePath);

  const bundleSha256 = hashFileSha256Sync(bundlePath);
  const bundleSize = fs.statSync(bundlePath).size;

  const finalBundleUrl =
    bundleUrl ||
    (localUrl
      ? pathToFileURL(bundlePath).href
      : `https://github.com/gabrielhsp-sys/craft-das-ferias-questionario/releases/download/pack-v${packVersion}/${bundleFilename}`);

  const manifest = {
    packVersion,
    mcVersion,
    forgeVersion,
    ...(minLauncherVersion ? { minLauncherVersion } : {}),
    serverAddress,
    azureClientId,
    bundleUrl: finalBundleUrl,
    bundleSha256,
    bundleSize
  };

  const manifestPath = path.resolve(outDir, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    bundlePath,
    manifestPath,
    manifest,
    fileCount: sortedPaths.length,
    extrasCount
  };
}

function parseCliArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--local-url') {
      args.localUrl = true;
    } else if (token === '--extras') {
      args.extras = true;
    } else if (token.startsWith('--')) {
      const key = token.slice(2);
      const val = argv[i + 1];
      if (val === undefined || val.startsWith('--')) {
        throw new Error(`Valor ausente para a opção --${key}.`);
      }
      args[key] = val;
      i += 1;
    }
  }
  return args;
}

function printHelp() {
  console.log(`Uso:
  node modpack/build-bundle.mjs --source <pasta-instancia> [opções]

Opções:
  --source <dir>           Pasta da instância ATM9-NF contendo mods/, config/, etc. (obrigatório)
  --overrides <dir>        Pasta de overrides (padrão: modpack/overrides)
  --out <dir>              Pasta de saída para .zip e manifest.json (padrão: modpack/out)
  --pack-version <ver>     Versão do pacote (padrão: 0.2.0)
  --mc-version <ver>       Versão do Minecraft (padrão: 1.20.1)
  --forge-version <ver>         Versão do Forge (padrão: 47.4.0)
  --min-launcher-version <ver>  Versão mínima recomendada do launcher (opcional)
  --server-address <addr>       IP:porta do servidor pré-configurado
  --azure-client-id <id>   Client ID Azure (deixe vazio para modo Nick no dia 1)
  --bundle-url <url>       URL pública customizada para o .zip no manifest.json
  --local-url              Grava bundleUrl como file:// apontando para o .zip gerado (para teste local)
  --extras                 Inclui os mods de modpack/extras.json (rode antes: node modpack/extras.mjs fetch)
`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    const cli = parseCliArgs(process.argv.slice(2));
    if (cli.help) {
      printHelp();
      process.exit(0);
    }

    const result = buildBundle({
      sourceDir: cli.source,
      overridesDir: cli.overrides,
      outDir: cli.out,
      packVersion: cli['pack-version'] || '0.2.0',
      mcVersion: cli['mc-version'] || '1.20.1',
      forgeVersion: cli['forge-version'] || '47.4.0',
      minLauncherVersion: cli['min-launcher-version'] || '',
      serverAddress: cli['server-address'] || '',
      azureClientId: cli['azure-client-id'] || '',
      bundleUrl: cli['bundle-url'],
      localUrl: Boolean(cli.localUrl),
      extras: Boolean(cli.extras)
    });

    console.log(`Bundle gerado: ${result.bundlePath}`);
    console.log(`Manifesto:     ${result.manifestPath}`);
    console.log(`Arquivos:      ${result.fileCount} (extras: ${result.extrasCount})`);
    console.log(`Tamanho:       ${result.manifest.bundleSize} bytes`);
    console.log(`SHA-256:       ${result.manifest.bundleSha256}`);
  } catch (err) {
    console.error(`Erro: ${err.message}`);
    process.exit(1);
  }
}
