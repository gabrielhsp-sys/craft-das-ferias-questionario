'use strict';

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { verifySha256 } = require('./manifest');

const STATE_FILENAME = '.craft-state.json';

// Managed modpack directories replaced cleanly on pack updates so removed mods/configs do not linger.
const MANAGED_DIRS = ['mods', 'config', 'kubejs', 'defaultconfigs', 'packmenu'];

// Player data and runtime directories that MUST NEVER be deleted or overwritten by modpack sync.
const PROTECTED_TOP_DIRS = new Set([
  'saves',
  'screenshots',
  'journeymap',
  'xaero',
  'logs',
  'crash-reports',
  'runtime',
  'versions',
  'libraries',
  'assets'
]);

// Config files applied ONLY on first install (preserved if user already has them).
const FIRST_INSTALL_ONLY_FILES = new Set(['options.txt', 'optionsof.txt', 'servers.dat']);

// Subpaths inside config/ preserved across modpack updates once customized by the player.
const PRESERVED_CONFIG_SUBPATHS = ['voicechat', path.join('jei', 'world'), 'oculus.properties'];

function normalizeEntryName(rawName) {
  return String(rawName || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
}

function isProtectedTopDir(name) {
  return PROTECTED_TOP_DIRS.has(String(name || '').toLowerCase());
}

function isFirstInstallOnlyFile(name) {
  return FIRST_INSTALL_ONLY_FILES.has(String(name || '').toLowerCase());
}

function isManagedDir(name) {
  return MANAGED_DIRS.includes(String(name || '').toLowerCase());
}

function hasFileCaseInsensitive(dir, filename) {
  if (fs.existsSync(path.join(dir, filename))) {
    return true;
  }
  const target = filename.toLowerCase();
  try {
    return fs.readdirSync(dir).some((entry) => entry.toLowerCase() === target);
  } catch {
    return false;
  }
}

function assertSafeRelativePath(entryName) {
  if (!entryName || entryName.includes('\0')) {
    throw new Error(`Entrada inválida no pacote: "${entryName}"`);
  }
  if (entryName.startsWith('/') || path.isAbsolute(entryName) || /^[A-Za-z]:/.test(entryName)) {
    throw new Error(`Caminho absoluto não permitido no pacote: "${entryName}"`);
  }
  const normalized = path.posix.normalize(entryName);
  if (normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) {
    throw new Error(`Tentativa de path traversal bloqueada no pacote: "${entryName}"`);
  }
  return normalized;
}

function readInstalledState(instanceDir) {
  const statePath = path.join(instanceDir, STATE_FILENAME);
  if (!fs.existsSync(statePath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function isInstanceInstalled(instanceDir) {
  const state = readInstalledState(instanceDir);
  if (!state || !state.packVersion || !state.bundleSha256) {
    return false;
  }
  return fs.existsSync(path.join(instanceDir, 'mods'));
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function moveDirSafe(src, dest) {
  try {
    fs.renameSync(src, dest);
  } catch (err) {
    if (err.code === 'EXDEV' || err.code === 'EPERM') {
      copyRecursive(src, dest);
      fs.rmSync(src, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

/**
 * Verifies a bundle zip against expectedSha256 and applies it to instanceDir.
 * - Aborts BEFORE touching instanceDir if SHA-256 fails or zip contains invalid/unsafe paths.
 * - Replaces managed dirs (mods/, config/, kubejs/, defaultconfigs/) via staging + backup swap.
 * - Never overwrites or deletes saves/, screenshots/, journeymap/, xaero/, or existing options.txt.
 *
 * @param {object} opts
 * @param {string} opts.zipPath
 * @param {string} opts.expectedSha256
 * @param {string} opts.instanceDir
 * @param {string} opts.packVersion
 * @param {string} [opts.mcVersion]
 * @param {string} [opts.forgeVersion]
 * @param {string} [opts.serverAddress]
 * @param {(event: { phase: string, percent: number, message: string }) => void} [opts.onProgress]
 */
async function applyBundle({
  zipPath,
  expectedSha256,
  instanceDir,
  packVersion,
  mcVersion = '1.20.1',
  forgeVersion = '47.4.0',
  serverAddress = '',
  onProgress = () => {}
}) {
  if (!fs.existsSync(zipPath)) {
    throw new Error(`Pacote do modpack não encontrado em: ${zipPath}`);
  }

  onProgress({ phase: 'verify', percent: 10, message: 'Verificando integridade SHA-256 do modpack...' });

  const verification = await verifySha256(zipPath, expectedSha256);
  if (!verification.ok) {
    throw new Error(
      `Hash SHA-256 divergente! Esperado ${verification.expected}, obtido ${verification.actual}. Instalação anterior preservada.`
    );
  }

  onProgress({ phase: 'extract', percent: 30, message: 'Validando arquivos do pacote...' });

  let zip;
  let entries;
  try {
    zip = new AdmZip(zipPath);
    entries = zip.getEntries();
  } catch (err) {
    throw new Error(`Pacote .zip corrompido ou ilegível: ${err.message}`);
  }

  const safeEntries = [];
  for (const entry of entries) {
    const rawName = Buffer.isBuffer(entry.rawEntryName)
      ? entry.rawEntryName.toString('utf8')
      : entry.entryName;
    const cleanedRaw = normalizeEntryName(rawName);
    if (cleanedRaw && cleanedRaw !== '.') {
      assertSafeRelativePath(cleanedRaw);
    }
    const cleaned = normalizeEntryName(entry.entryName);
    if (!cleaned || cleaned === '.') continue;
    const safeRel = assertSafeRelativePath(cleaned);
    const topSegment = safeRel.split('/')[0];
    if (isProtectedTopDir(topSegment)) {
      continue;
    }
    safeEntries.push({ entry, safeRel, topSegment });
  }

  fs.mkdirSync(instanceDir, { recursive: true });

  const stagingDir = path.join(instanceDir, `.craft-staging-${Date.now()}-${process.pid}`);
  const backupDir = path.join(instanceDir, `.craft-backup-${Date.now()}-${process.pid}`);

  const updated = [];
  const skippedExisting = [];

  let keepBackupOnFailure = false;
  try {
    fs.mkdirSync(stagingDir, { recursive: true });

    const total = Math.max(1, safeEntries.length);
    safeEntries.forEach(({ entry, safeRel }, index) => {
      const target = path.join(stagingDir, ...safeRel.split('/'));
      if (entry.isDirectory) {
        fs.mkdirSync(target, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, entry.getData());
      }
      if (index % 25 === 0 || index === total - 1) {
        const pct = 30 + Math.round(((index + 1) / total) * 45);
        onProgress({ phase: 'extract', percent: pct, message: `Extraindo arquivos (${index + 1}/${total})...` });
      }
    });

    onProgress({ phase: 'apply', percent: 80, message: 'Atualizando mods e configurações...' });

    // Preserve user config preferences inside config/ before swapping (voicechat, jei/world, oculus)
    const stagedConfigDir = path.join(stagingDir, 'config');
    if (fs.existsSync(stagedConfigDir)) {
      for (const relSubpath of PRESERVED_CONFIG_SUBPATHS) {
        const existingUserConfig = path.join(instanceDir, 'config', relSubpath);
        if (!fs.existsSync(existingUserConfig)) continue;
        const stagedUserConfig = path.join(stagedConfigDir, relSubpath);
        if (fs.existsSync(stagedUserConfig)) {
          fs.rmSync(stagedUserConfig, { recursive: true, force: true });
        }
        copyRecursive(existingUserConfig, stagedUserConfig);
      }
    }

    // Swap managed directories safely with backup/rollback
    const backedUp = [];
    try {
      for (const dirName of MANAGED_DIRS) {
        const destDir = path.join(instanceDir, dirName);
        const stagedManaged = path.join(stagingDir, dirName);

        if (fs.existsSync(destDir)) {
          fs.mkdirSync(backupDir, { recursive: true });
          const bkp = path.join(backupDir, dirName);
          // Register BEFORE moving so partial fallback copy/remove failures still trigger rollback.
          backedUp.push(dirName);
          moveDirSafe(destDir, bkp);
        }

        if (fs.existsSync(stagedManaged)) {
          moveDirSafe(stagedManaged, destDir);
          updated.push(dirName);
        }
      }
    } catch (swapErr) {
      // Rollback managed directories from backup without destroying locked/partial dirs
      const rollbackErrors = [];
      for (const dirName of backedUp) {
        const destDir = path.join(instanceDir, dirName);
        const bkp = path.join(backupDir, dirName);
        if (!fs.existsSync(bkp)) continue;
        try {
          if (fs.existsSync(destDir)) {
            copyRecursive(bkp, destDir);
          } else {
            moveDirSafe(bkp, destDir);
          }
        } catch (rbErr) {
          keepBackupOnFailure = true;
          rollbackErrors.push(`${dirName}: ${rbErr.message}`);
        }
      }
      if (rollbackErrors.length > 0) {
        throw new Error(
          `${swapErr.message} (Rollback incompleto; backup preservado em ${backupDir}: ${rollbackErrors.join('; ')})`
        );
      }
      throw swapErr;
    }

    // Apply remaining non-managed, non-protected top-level files/dirs
    const stagedTopItems = fs.readdirSync(stagingDir);
    for (const item of stagedTopItems) {
      if (isProtectedTopDir(item) || isManagedDir(item) || item.toLowerCase() === STATE_FILENAME) {
        continue;
      }
      const srcPath = path.join(stagingDir, item);
      const destPath = path.join(instanceDir, item);
      const stat = fs.statSync(srcPath);

      if (!stat.isDirectory() && isFirstInstallOnlyFile(item)) {
        if (hasFileCaseInsensitive(instanceDir, item)) {
          skippedExisting.push(item);
          continue;
        }
        fs.copyFileSync(srcPath, destPath);
        updated.push(item);
      } else if (stat.isDirectory()) {
        copyRecursive(srcPath, destPath);
        updated.push(item);
      } else {
        fs.copyFileSync(srcPath, destPath);
        updated.push(item);
      }
    }

    const nextState = {
      packVersion,
      mcVersion,
      forgeVersion,
      serverAddress,
      bundleSha256: verification.expected,
      installedAt: new Date().toISOString()
    };
    fs.writeFileSync(path.join(instanceDir, STATE_FILENAME), JSON.stringify(nextState, null, 2), 'utf8');

    onProgress({ phase: 'apply', percent: 100, message: `Modpack v${packVersion} pronto!` });

    return {
      state: nextState,
      updated,
      skippedExisting
    };
  } finally {
    if (fs.existsSync(stagingDir)) {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }
    if (!keepBackupOnFailure && fs.existsSync(backupDir)) {
      fs.rmSync(backupDir, { recursive: true, force: true });
    }
  }
}

function cleanupDownloadCaches(cacheDir) {
  if (!cacheDir || !fs.existsSync(cacheDir)) {
    return [];
  }
  const removed = [];
  for (const entry of fs.readdirSync(cacheDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const name = entry.name;
    if (
      /^bundle-.*\.zip(\.tmp|\.part(-\d+)?)?$/i.test(name) ||
      /^temurin-jre17-.*\.(zip|tar\.gz)(\.tmp|\.part(-\d+)?)?$/i.test(name) ||
      /^temurin-jre17-.*\.tmp$/i.test(name)
    ) {
      try {
        fs.rmSync(path.join(cacheDir, name), { force: true });
        removed.push(name);
      } catch {
        // Ignore transient lock on Windows; next launch cleans it up.
      }
    }
  }
  return removed;
}

module.exports = {
  STATE_FILENAME,
  MANAGED_DIRS,
  PROTECTED_TOP_DIRS,
  FIRST_INSTALL_ONLY_FILES,
  PRESERVED_CONFIG_SUBPATHS,
  readInstalledState,
  isInstanceInstalled,
  applyBundle,
  cleanupDownloadCaches
};
