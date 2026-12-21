'use strict';

const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { fileURLToPath } = require('url');
const { version: LAUNCHER_VERSION } = require('../package.json');

const DEFAULT_MANIFEST_URL =
  'https://github.com/gabrielhsp-sys/craft-das-ferias-questionario/releases/latest/download/manifest.json';

const DEFAULT_USER_CONFIG = {
  authMode: 'offline',
  nick: '',
  ramMode: 'auto',
  ramMb: null,
  hideOnLaunch: true,
  manifestUrl: '',
  microsoftAuth: null
};

function getPaths(userDataDir) {
  const instanceDir = path.join(userDataDir, 'instance');
  const runtimeDir = path.join(instanceDir, 'runtime', 'java17');
  const cacheDir = path.join(userDataDir, 'cache');
  const logsDir = path.join(userDataDir, 'logs');
  return {
    userDataDir,
    instanceDir,
    runtimeDir,
    cacheDir,
    logsDir,
    logFile: path.join(logsDir, 'launcher.log'),
    configFile: path.join(userDataDir, 'launcher-config.json')
  };
}

function getManifestUrl(userConfig = {}, { devManifestPath = '' } = {}) {
  if (process.env.CRAFT_MANIFEST_URL && process.env.CRAFT_MANIFEST_URL.trim()) {
    return process.env.CRAFT_MANIFEST_URL.trim();
  }
  if (userConfig && typeof userConfig.manifestUrl === 'string' && userConfig.manifestUrl.trim()) {
    return userConfig.manifestUrl.trim();
  }
  if (devManifestPath && fs.existsSync(devManifestPath)) {
    return require('url').pathToFileURL(devManifestPath).href;
  }
  return DEFAULT_MANIFEST_URL;
}

function readUserConfig(configFile) {
  if (!fs.existsSync(configFile)) {
    return { ...DEFAULT_USER_CONFIG };
  }
  try {
    const raw = fs.readFileSync(configFile, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_USER_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return { ...DEFAULT_USER_CONFIG };
  }
}

function writeUserConfig(configFile, patch) {
  const current = readUserConfig(configFile);
  const next = { ...current, ...patch };
  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
  if (process.platform !== 'win32') {
    try {
      fs.chmodSync(configFile, 0o600);
    } catch {
      // Ignore chmod failure on filesystems that disallow POSIX mode changes
    }
  }
  return next;
}

async function fetchText(url, { timeoutMs = 15000 } = {}) {
  if (typeof url !== 'string' || !url.trim()) {
    throw new Error('URL do manifesto vazia.');
  }

  if (url.startsWith('file://')) {
    const localPath = fileURLToPath(url);
    return fs.promises.readFile(localPath, 'utf8');
  }

  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': `craft-das-ferias-launcher/${LAUNCHER_VERSION}`
    }
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ao buscar ${url}`);
  }

  return res.text();
}

function pipeToFile(readable, destPath, onChunk) {
  return new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(destPath);
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      if (typeof readable.destroy === 'function' && !readable.destroyed) {
        readable.destroy();
      }
      const finishReject = () => reject(err);
      if (writer.closed) {
        finishReject();
      } else {
        writer.once('close', finishReject);
        writer.destroy();
      }
    };

    readable.on('data', (chunk) => {
      if (!settled && onChunk) onChunk(chunk);
    });
    readable.on('error', fail);
    writer.on('error', fail);
    writer.on('finish', () => {
      if (settled) return;
      settled = true;
      resolve();
    });

    readable.pipe(writer);
  });
}

async function downloadFile(url, destPath, { onProgress = () => {}, timeoutMs = 600000 } = {}) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const tempPath = `${destPath}.part-${Date.now()}`;

  try {
    if (url.startsWith('file://')) {
      const srcPath = fileURLToPath(url);
      const stat = await fs.promises.stat(srcPath);
      const total = stat.size;
      let received = 0;

      const reader = fs.createReadStream(srcPath);
      await pipeToFile(reader, tempPath, (chunk) => {
        received += chunk.length;
        const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
        onProgress({ received, total, percent });
      });

      fs.renameSync(tempPath, destPath);
      return destPath;
    }

    const res = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': `craft-das-ferias-launcher/${LAUNCHER_VERSION}`
      }
    });

    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status} ao baixar ${url}`);
    }

    const total = Number(res.headers.get('content-length') || 0);
    let received = 0;

    const nodeStream = Readable.fromWeb(res.body);
    await pipeToFile(nodeStream, tempPath, (chunk) => {
      received += chunk.length;
      const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
      onProgress({ received, total, percent });
    });

    fs.renameSync(tempPath, destPath);
    return destPath;
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) {
        fs.rmSync(tempPath, { force: true });
      }
    } catch {
      // Preserve original error if temp cleanup fails (e.g. EBUSY on Windows)
    }
    throw err;
  }
}

/**
 * Rotates `launcher.log` to `launcher.prev.log` when it exceeds `maxBytes` so
 * long multi-session play does not bloat the log file to ~100 MB.
 */
function rotateLogFile(logFile, maxBytes = 4 * 1024 * 1024) {
  if (!logFile || !fs.existsSync(logFile)) {
    return { rotated: false };
  }
  try {
    const stat = fs.statSync(logFile);
    if (stat.size <= maxBytes) {
      return { rotated: false, size: stat.size };
    }
    const prevFile = logFile.replace(/\.log$/i, '.prev.log');
    if (prevFile !== logFile && fs.existsSync(prevFile)) {
      fs.rmSync(prevFile, { force: true });
    }
    if (prevFile !== logFile) {
      fs.renameSync(logFile, prevFile);
      return { rotated: true, prevFile, previousSize: stat.size };
    }
    fs.truncateSync(logFile, 0);
    return { rotated: true, prevFile: null, previousSize: stat.size };
  } catch {
    return { rotated: false };
  }
}

module.exports = {
  DEFAULT_MANIFEST_URL,
  DEFAULT_USER_CONFIG,
  getPaths,
  getManifestUrl,
  readUserConfig,
  writeUserConfig,
  fetchText,
  downloadFile,
  rotateLogFile
};
