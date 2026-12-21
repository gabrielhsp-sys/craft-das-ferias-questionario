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

function encodeUserConfig(config, secretCodec) {
  const persisted = { ...config };
  if (secretCodec && typeof secretCodec.isAvailable === 'function' && secretCodec.isAvailable()) {
    if (persisted.microsoftAuth && typeof persisted.microsoftAuth === 'object') {
      const encryptedBuf = secretCodec.encryptString(JSON.stringify(persisted.microsoftAuth));
      persisted.microsoftAuthEncrypted = Buffer.from(encryptedBuf).toString('base64');
      delete persisted.microsoftAuth;
    } else {
      delete persisted.microsoftAuthEncrypted;
    }
  }
  return persisted;
}

function readUserConfig(configFile, secretCodec = null) {
  if (!fs.existsSync(configFile)) {
    return { ...DEFAULT_USER_CONFIG };
  }
  try {
    const raw = fs.readFileSync(configFile, 'utf8');
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_USER_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    const hasCodec = Boolean(secretCodec && typeof secretCodec.isAvailable === 'function' && secretCodec.isAvailable());

    if (typeof merged.microsoftAuthEncrypted === 'string' && merged.microsoftAuthEncrypted) {
      if (hasCodec) {
        try {
          const decrypted = secretCodec.decryptString(Buffer.from(merged.microsoftAuthEncrypted, 'base64'));
          const authObj = JSON.parse(decrypted);
          merged.microsoftAuth = authObj && typeof authObj === 'object' ? authObj : null;
        } catch {
          merged.microsoftAuth = null;
        }
      } else {
        merged.microsoftAuth = null;
      }
    } else if (merged.microsoftAuth && hasCodec) {
      // Legacy plaintext token found while safeStorage is active; rewrite encrypted silently.
      try {
        const encoded = encodeUserConfig(merged, secretCodec);
        fs.writeFileSync(configFile, JSON.stringify(encoded, null, 2), { encoding: 'utf8', mode: 0o600 });
      } catch {
        // Non-fatal; next write will encrypt
      }
    }

    delete merged.microsoftAuthEncrypted;
    return merged;
  } catch {
    return { ...DEFAULT_USER_CONFIG };
  }
}

function writeUserConfig(configFile, patch, secretCodec = null) {
  const current = readUserConfig(configFile, secretCodec);
  const next = { ...current, ...patch };
  delete next.microsoftAuthEncrypted;
  const persisted = encodeUserConfig(next, secretCodec);

  fs.mkdirSync(path.dirname(configFile), { recursive: true });
  fs.writeFileSync(configFile, JSON.stringify(persisted, null, 2), { encoding: 'utf8', mode: 0o600 });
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

function pipeToFile(readable, destPath, onChunk, { flags = 'w' } = {}) {
  return new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(destPath, { flags });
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

function parseTotalFromContentRange(header) {
  if (typeof header !== 'string') return 0;
  const match = header.match(/\/(\d+)\s*$/);
  return match ? Number(match[1]) : 0;
}

/**
 * Downloads `url` to `destPath` with a per-chunk inactivity timeout (`stallTimeoutMs`, default 60s)
 * and HTTP Range resume against a deterministic `.part` file so slow links never hit a fixed total cap.
 */
async function downloadFile(url, destPath, { onProgress = () => {}, stallTimeoutMs, timeoutMs } = {}) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const inactivityMs =
    Number.isFinite(stallTimeoutMs) && stallTimeoutMs > 0
      ? stallTimeoutMs
      : Number.isFinite(timeoutMs) && timeoutMs > 0
        ? timeoutMs
        : 60000;
  const tempPath = `${destPath}.part`;

  if (url.startsWith('file://')) {
    const srcPath = fileURLToPath(url);
    const stat = await fs.promises.stat(srcPath);
    const total = stat.size;
    let received = 0;

    const reader = fs.createReadStream(srcPath);
    await pipeToFile(
      reader,
      tempPath,
      (chunk) => {
        received += chunk.length;
        const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
        onProgress({ received, total, percent });
      },
      { flags: 'w' }
    );

    fs.renameSync(tempPath, destPath);
    return destPath;
  }

  const attempt = async (allowResume) => {
    const existingBytes = allowResume && fs.existsSync(tempPath) ? fs.statSync(tempPath).size : 0;
    const controller = new AbortController();
    let stallTimer = null;

    const clearStall = () => {
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    const armStall = () => {
      clearStall();
      stallTimer = setTimeout(() => {
        controller.abort(
          new Error(`Download sem transferência por ${Math.max(1, Math.round(inactivityMs / 1000))}s ao baixar ${url}`)
        );
      }, inactivityMs);
    };

    const headers = {
      'User-Agent': `craft-das-ferias-launcher/${LAUNCHER_VERSION}`
    };
    if (existingBytes > 0) {
      headers.Range = `bytes=${existingBytes}-`;
    }

    armStall();
    let res;
    try {
      res = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers
      });
    } catch (err) {
      clearStall();
      throw err;
    }

    if (res.status === 416 && existingBytes > 0) {
      clearStall();
      try {
        await res.body?.cancel();
      } catch {
        // ignore cancel failure
      }
      fs.rmSync(tempPath, { force: true });
      return attempt(false);
    }

    if (!res.ok || !res.body) {
      clearStall();
      throw new Error(`HTTP ${res.status} ao baixar ${url}`);
    }

    armStall();
    const resumed = res.status === 206 && existingBytes > 0;
    const contentLen = Number(res.headers.get('content-length') || 0);
    const total = resumed
      ? parseTotalFromContentRange(res.headers.get('content-range')) || existingBytes + contentLen
      : contentLen;
    let received = resumed ? existingBytes : 0;

    if (resumed && total > 0) {
      onProgress({
        received,
        total,
        percent: Math.min(100, Math.round((received / total) * 100))
      });
    }

    const nodeStream = Readable.fromWeb(res.body);
    try {
      await pipeToFile(
        nodeStream,
        tempPath,
        (chunk) => {
          armStall();
          received += chunk.length;
          const percent = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
          onProgress({ received, total, percent });
        },
        { flags: resumed ? 'a' : 'w' }
      );
    } finally {
      clearStall();
    }

    fs.renameSync(tempPath, destPath);
    return destPath;
  };

  return attempt(true);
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
