'use strict';

const crypto = require('crypto');
const fs = require('fs');

const SHA256_REGEX = /^[a-f0-9]{64}$/i;
const URL_REGEX = /^(https?:|file:)\/\//i;

/**
 * Validates and normalizes a remote modpack manifest object.
 *
 * Expected shape (arch-spine-launcher.md):
 * { packVersion, mcVersion, forgeVersion, serverAddress, azureClientId, bundleUrl, bundleSha256, bundleSize }
 *
 * @param {unknown} raw
 */
function validateManifest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Manifesto inválido: JSON precisa ser um objeto.');
  }

  const requiredStrings = ['packVersion', 'mcVersion', 'forgeVersion', 'bundleUrl', 'bundleSha256'];
  for (const field of requiredStrings) {
    if (typeof raw[field] !== 'string' || !raw[field].trim()) {
      throw new Error(`Manifesto inválido: campo obrigatório "${field}" ausente ou vazio.`);
    }
  }

  const bundleUrl = raw.bundleUrl.trim();
  if (!URL_REGEX.test(bundleUrl)) {
    throw new Error('Manifesto inválido: "bundleUrl" precisa começar com https://, http:// ou file://.');
  }

  const bundleSha256 = raw.bundleSha256.trim().toLowerCase();
  if (!SHA256_REGEX.test(bundleSha256)) {
    throw new Error('Manifesto inválido: "bundleSha256" precisa ser um hash SHA-256 hexadecimal de 64 caracteres.');
  }

  let bundleSize = 0;
  if (raw.bundleSize !== undefined && raw.bundleSize !== null) {
    bundleSize = Number(raw.bundleSize);
    if (!Number.isFinite(bundleSize) || bundleSize <= 0) {
      throw new Error('Manifesto inválido: "bundleSize" precisa ser um número positivo.');
    }
  }

  return {
    packVersion: raw.packVersion.trim(),
    mcVersion: raw.mcVersion.trim(),
    forgeVersion: raw.forgeVersion.trim(),
    serverAddress: typeof raw.serverAddress === 'string' ? raw.serverAddress.trim() : '',
    azureClientId: typeof raw.azureClientId === 'string' ? raw.azureClientId.trim() : '',
    bundleUrl,
    bundleSha256,
    bundleSize
  };
}

/**
 * Parses and validates raw JSON text of a manifest.
 *
 * @param {string} jsonText
 */
function parseManifestJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Manifesto corrompido (JSON inválido): ${err.message}`);
  }
  return validateManifest(parsed);
}

/**
 * Computes the SHA-256 hex digest of a file on disk using streaming I/O.
 *
 * @param {string} filePath
 * @returns {Promise<string>}
 */
function hashFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

/**
 * Verifies a file's SHA-256 against the expected hex digest.
 *
 * @param {string} filePath
 * @param {string} expectedSha256
 * @returns {Promise<{ ok: boolean, actual: string, expected: string }>}
 */
async function verifySha256(filePath, expectedSha256) {
  if (typeof expectedSha256 !== 'string' || !SHA256_REGEX.test(expectedSha256.trim())) {
    throw new Error('Hash SHA-256 esperado inválido.');
  }
  const expected = expectedSha256.trim().toLowerCase();
  const actual = await hashFileSha256(filePath);
  return {
    ok: actual === expected,
    actual,
    expected
  };
}

/**
 * Determines whether the local instance needs to download/apply the manifest bundle.
 *
 * @param {object} manifest
 * @param {object|null|undefined} installedState
 * @returns {boolean}
 */
function needsSync(manifest, installedState) {
  if (!installedState || typeof installedState !== 'object') {
    return true;
  }
  const installedHash = String(installedState.bundleSha256 || '').toLowerCase();
  const installedVer = String(installedState.packVersion || '');
  return installedHash !== manifest.bundleSha256 || installedVer !== manifest.packVersion;
}

/**
 * Resolves whether launch can proceed when the remote manifest is available,
 * missing with an existing local install (offline fallback), or missing on first run.
 */
function resolveLaunchSource({ manifest, installed, manifestError = '' }) {
  if (manifest) {
    return { ok: true, mode: 'online', warning: '' };
  }
  if (installed) {
    return {
      ok: true,
      mode: 'offline-local',
      warning: 'Sem conexão com o manifesto remoto — iniciando instância local já instalada.'
    };
  }
  return {
    ok: false,
    mode: 'blocked',
    error: `Não foi possível baixar o manifesto do modpack (${manifestError || 'sem conexão'}) e nenhuma instalação local foi encontrada. Verifique sua internet e clique em "Tentar de novo".`
  };
}

const WINDOWS_HEAP_CORRUPTION_EXIT = 3221226356; // 0xC0000374

/**
 * Formats a Minecraft process exit payload so non-zero crashes never fail silently,
 * while filtering benign Windows GPU/GLFW driver teardown faults after normal quit.
 */
function buildExitReport(exitCode, recentLogs = [], logPath = '') {
  const code = typeof exitCode === 'number' ? exitCode : 1;
  const tailLogs = Array.isArray(recentLogs) ? recentLogs.slice(-40) : [];
  const cleanShutdown =
    code === WINDOWS_HEAP_CORRUPTION_EXIT &&
    tailLogs.some(
      (line) =>
        typeof line === 'string' &&
        (line.includes('[minecraft/Minecraft]: Stopping!') ||
          line.includes('Shutting down culling task!') ||
          line.includes('Stopping worker threads'))
    );

  if (cleanShutdown) {
    return {
      code: 0,
      crashed: false,
      shutdownCode: code,
      tailLogs,
      logPath: String(logPath || '')
    };
  }

  return {
    code,
    crashed: code !== 0,
    tailLogs,
    logPath: String(logPath || '')
  };
}

module.exports = {
  SHA256_REGEX,
  validateManifest,
  parseManifestJson,
  hashFileSha256,
  verifySha256,
  needsSync,
  resolveLaunchSource,
  buildExitReport
};
