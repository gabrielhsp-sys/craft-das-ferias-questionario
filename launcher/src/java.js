'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const AdmZip = require('adm-zip');
const { downloadFile } = require('./config');

const execFileAsync = promisify(execFile);

function getAdoptiumDownloadInfo(platform = process.platform, arch = process.arch) {
  let osName;
  let ext;
  if (platform === 'win32') {
    osName = 'windows';
    ext = '.zip';
  } else if (platform === 'linux') {
    osName = 'linux';
    ext = '.tar.gz';
  } else {
    throw new Error(`Plataforma não suportada para Java 17 automático: ${platform}`);
  }

  let archName;
  if (arch === 'x64') {
    archName = 'x64';
  } else if (arch === 'arm64') {
    archName = 'aarch64';
  } else {
    throw new Error(`Arquitetura não suportada para Java 17 automático: ${arch}`);
  }

  const url = `https://api.adoptium.net/v3/binary/latest/17/ga/${osName}/${archName}/jre/hotspot/normal/eclipse`;
  return { url, ext, osName, archName };
}

function findJavaExecutable(runtimeDir, platform = process.platform) {
  if (!fs.existsSync(runtimeDir)) {
    return null;
  }

  const exeName = platform === 'win32' ? 'java.exe' : 'java';
  const direct = path.join(runtimeDir, 'bin', exeName);
  if (fs.existsSync(direct)) {
    return direct;
  }

  let entries;
  try {
    entries = fs.readdirSync(runtimeDir, { withFileTypes: true });
  } catch {
    return null;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const nested = path.join(runtimeDir, entry.name, 'bin', exeName);
    if (fs.existsSync(nested)) {
      return nested;
    }
  }

  return null;
}

/**
 * Ensures an isolated Eclipse Temurin Java 17 runtime exists under runtimeDir.
 * Downloads from Adoptium API only on first run.
 */
async function ensureJava17({
  runtimeDir,
  cacheDir,
  onProgress = () => {},
  platform = process.platform,
  arch = process.arch
}) {
  const existing = findJavaExecutable(runtimeDir, platform);
  if (existing) {
    onProgress({ phase: 'java', percent: 100, message: 'Java 17 pronto.' });
    return existing;
  }

  const info = getAdoptiumDownloadInfo(platform, arch);
  const archivePath = path.join(cacheDir, `temurin-jre17-${info.osName}-${info.archName}${info.ext}`);

  onProgress({ phase: 'java', percent: 5, message: 'Baixando Java 17 (Temurin)...' });

  await downloadFile(info.url, archivePath, {
    onProgress: ({ percent }) => {
      onProgress({
        phase: 'java',
        percent: Math.max(5, Math.min(80, Math.round(5 + percent * 0.75))),
        message: `Baixando Java 17 (${percent}%)...`
      });
    }
  });

  onProgress({ phase: 'java', percent: 85, message: 'Extraindo Java 17...' });

  if (fs.existsSync(runtimeDir)) {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }
  fs.mkdirSync(runtimeDir, { recursive: true });

  if (info.ext === '.zip') {
    const zip = new AdmZip(archivePath);
    zip.extractAllTo(runtimeDir, true);
  } else {
    await execFileAsync('tar', ['-xzf', archivePath, '-C', runtimeDir]);
  }

  const javaBin = findJavaExecutable(runtimeDir, platform);
  if (!javaBin) {
    throw new Error('Java 17 foi extraído, mas o executável bin/java não foi encontrado.');
  }

  if (platform !== 'win32') {
    fs.chmodSync(javaBin, 0o755);
  }

  try {
    fs.rmSync(archivePath, { force: true });
  } catch {
    // Non-fatal: archive is already extracted into runtimeDir.
  }

  onProgress({ phase: 'java', percent: 100, message: 'Java 17 instalado!' });
  return javaBin;
}

module.exports = {
  getAdoptiumDownloadInfo,
  findJavaExecutable,
  ensureJava17
};
