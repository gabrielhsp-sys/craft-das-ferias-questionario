'use strict';

const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');
const { downloadFile } = require('./config');
const { getJvmArgs, getJvmEnv } = require('./core/ram');
const { redactSensitiveText } = require('./core/auth');

const FORGE_MAVEN_BASE = 'https://maven.minecraftforge.net/net/minecraftforge/forge';
const MICROSOFT_REDIRECT = 'https://login.live.com/oauth20_desktop.srf';

function resolveForgePlaceholder(arg, { libraryDirectory, classpathSeparator, versionName }) {
  return String(arg)
    .replace(/\$\{library_directory\}/g, libraryDirectory)
    .replace(/\$\{classpath_separator\}/g, classpathSeparator)
    .replace(/\$\{version_name\}/g, versionName);
}

function matchesRuleOs(rules, platform) {
  if (!Array.isArray(rules) || rules.length === 0) return true;
  const osName = platform === 'win32' ? 'windows' : platform === 'darwin' ? 'osx' : 'linux';
  let allowed = false;
  for (const rule of rules) {
    const ruleOs = rule && rule.os && rule.os.name;
    const osMatch = !ruleOs || ruleOs === osName;
    if (osMatch) {
      allowed = rule.action === 'allow';
    }
  }
  return allowed;
}

/**
 * Extracts and resolves Forge 1.20.1 JPMS `arguments.jvm` flags from `version.json`
 * inside the Forge installer jar, because MCLC 3.18.2 ignores `arguments.jvm`.
 */
function extractForgeJvmArgs(forgeInstallerPath, instanceDir, platform = process.platform) {
  if (!forgeInstallerPath || !fs.existsSync(forgeInstallerPath)) {
    return [];
  }

  let versionJson;
  try {
    const zip = new AdmZip(forgeInstallerPath);
    const raw = zip.readAsText('version.json');
    if (!raw) return [];
    versionJson = JSON.parse(raw);
  } catch {
    return [];
  }

  const jvmEntries =
    versionJson && versionJson.arguments && Array.isArray(versionJson.arguments.jvm)
      ? versionJson.arguments.jvm
      : [];

  if (jvmEntries.length === 0) {
    return [];
  }

  const replacements = {
    libraryDirectory: path.resolve(instanceDir, 'libraries'),
    classpathSeparator: platform === 'win32' ? ';' : ':',
    versionName: String(versionJson.id || '')
  };

  const resolved = [];
  for (const entry of jvmEntries) {
    if (typeof entry === 'string') {
      resolved.push(resolveForgePlaceholder(entry, replacements));
    } else if (entry && typeof entry === 'object' && matchesRuleOs(entry.rules, platform)) {
      const values = Array.isArray(entry.value) ? entry.value : [entry.value];
      for (const v of values) {
        if (typeof v === 'string') {
          resolved.push(resolveForgePlaceholder(v, replacements));
        }
      }
    }
  }

  return resolved;
}

/**
 * MCLC caches `<instanceDir>/forge/<mcVersion>/version.json` keyed only by `mcVersion`.
 * Removes the cached file when its `id` does not match the requested `forgeVersion`.
 */
function invalidateStaleForgeCache(instanceDir, mcVersion, forgeVersion) {
  const cleanMc = String(mcVersion || '').trim();
  const cleanForge = String(forgeVersion || '').trim();
  if (!cleanMc || !cleanForge) {
    return { invalidated: false };
  }

  const versionPath = path.join(instanceDir, 'forge', cleanMc, 'version.json');
  if (!fs.existsSync(versionPath)) {
    return { invalidated: false };
  }

  const pureForge = cleanForge.startsWith(`${cleanMc}-`)
    ? cleanForge.slice(cleanMc.length + 1)
    : cleanForge;

  let cachedId = '';
  try {
    const parsed = JSON.parse(fs.readFileSync(versionPath, 'utf8'));
    cachedId = String((parsed && parsed.id) || '');
  } catch {
    fs.rmSync(versionPath, { force: true });
    return { invalidated: true, previousId: null };
  }

  const expectedIds = new Set([
    `${cleanMc}-forge-${pureForge}`,
    `${cleanMc}-${pureForge}`
  ]);

  if (!expectedIds.has(cachedId) && !cachedId.endsWith(`-${pureForge}`)) {
    fs.rmSync(versionPath, { force: true });
    return { invalidated: true, previousId: cachedId };
  }

  return { invalidated: false, cachedId };
}

function buildForgeInstallerInfo(mcVersion, forgeVersion) {
  const cleanMc = String(mcVersion || '1.20.1').trim();
  const cleanForge = String(forgeVersion || '47.4.0').trim();
  const fullVersion = cleanForge.startsWith(`${cleanMc}-`)
    ? cleanForge
    : `${cleanMc}-${cleanForge}`;
  const filename = `forge-${fullVersion}-installer.jar`;
  const url = `${FORGE_MAVEN_BASE}/${fullVersion}/${filename}`;
  return { fullVersion, filename, url };
}

async function ensureForgeInstaller({
  mcVersion,
  forgeVersion,
  cacheDir,
  onProgress = () => {}
}) {
  const info = buildForgeInstallerInfo(mcVersion, forgeVersion);
  const destPath = path.join(cacheDir, info.filename);

  if (fs.existsSync(destPath)) {
    const stat = fs.statSync(destPath);
    if (stat.size > 1024) {
      onProgress({ phase: 'forge', percent: 100, message: `Forge ${info.fullVersion} em cache.` });
      return destPath;
    }
  }

  onProgress({
    phase: 'forge',
    percent: 10,
    message: `Baixando instalador Forge ${info.fullVersion}...`
  });

  await downloadFile(info.url, destPath, {
    onProgress: ({ percent }) => {
      onProgress({
        phase: 'forge',
        percent: Math.max(10, Math.min(99, percent)),
        message: `Baixando Forge ${info.fullVersion} (${percent}%)...`
      });
    }
  });

  onProgress({ phase: 'forge', percent: 100, message: `Forge ${info.fullVersion} pronto.` });
  return destPath;
}

function createMsmcAuth(azureClientId) {
  const { Auth } = require('msmc');
  const trimmed = typeof azureClientId === 'string' ? azureClientId.trim() : '';
  if (trimmed) {
    return new Auth({
      client_id: trimmed,
      redirect: MICROSOFT_REDIRECT,
      prompt: 'select_account'
    });
  }
  return new Auth('select_account');
}

function cleanChromeUserAgent(rawUa) {
  return String(rawUa || '')
    .replace(/\s*craft-das-ferias-launcher\/[^\s]+/gi, '')
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function captureMicrosoftAuthCode(authManager) {
  const { BrowserWindow, session } = require('electron');
  const redirectPrefix = authManager.token.redirect;
  const authUrl = authManager.createLink();
  const partition = `ms-auth-${Date.now()}`;
  const authSession = session.fromPartition(partition, { cache: false });

  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      if (!authWin.isDestroyed()) {
        authWin.close();
      }
      fn(value);
    };

    const authWin = new BrowserWindow({
      width: 520,
      height: 680,
      resizable: true,
      autoHideMenuBar: true,
      title: 'Entrar com Microsoft — Craft das Férias',
      webPreferences: {
        partition,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    });

    const cleanUa = cleanChromeUserAgent(authWin.webContents.getUserAgent());
    if (cleanUa) {
      authSession.setUserAgent(cleanUa);
      authWin.webContents.setUserAgent(cleanUa);
    }

    const inspectUrl = (targetUrl) => {
      if (!targetUrl || !targetUrl.startsWith(redirectPrefix)) return false;
      const queryIdx = targetUrl.indexOf('?');
      const params = new URLSearchParams(queryIdx >= 0 ? targetUrl.slice(queryIdx + 1) : '');
      const code = params.get('code');
      const err = params.get('error_description') || params.get('error');
      if (code) {
        finish(resolve, code);
        return true;
      }
      if (err) {
        finish(reject, new Error(err));
        return true;
      }
      return false;
    };

    authWin.setMenu(null);
    authWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    authWin.webContents.on('will-redirect', (_e, url) => inspectUrl(url));
    authWin.webContents.on('did-navigate', (_e, url) => inspectUrl(url));
    authWin.webContents.on('did-finish-load', () => inspectUrl(authWin.webContents.getURL()));
    authWin.on('closed', () => {
      if (!settled) {
        settled = true;
        reject('error.gui.closed');
      }
    });

    authWin.loadURL(authUrl, cleanUa ? { userAgent: cleanUa } : undefined);
  });
}

async function authenticateMicrosoft({ azureClientId = '' } = {}) {
  const authManager = createMsmcAuth(azureClientId);
  const code = await captureMicrosoftAuthCode(authManager);
  const xboxManager = await authManager.login(code);
  const mcToken = await xboxManager.getMinecraft();
  if (!mcToken || !mcToken.profile) {
    throw new Error('Conta Microsoft autenticada, mas nenhum perfil de Minecraft Java foi encontrado.');
  }

  return {
    mclcAuth: mcToken.mclc(true),
    profile: {
      id: mcToken.profile.id,
      name: mcToken.profile.name
    }
  };
}

async function refreshMicrosoftAuth({ azureClientId = '', refreshToken }) {
  if (!refreshToken) {
    throw new Error('Sessão Microsoft ausente para renovação.');
  }

  const authManager = createMsmcAuth(azureClientId);
  const xboxManager = await authManager.refresh(refreshToken);
  const mcToken = await xboxManager.getMinecraft();
  return {
    mclcAuth: mcToken.mclc(true),
    profile: {
      id: mcToken.profile.id,
      name: mcToken.profile.name
    }
  };
}

async function launchMinecraft({
  instanceDir,
  javaPath,
  forgeInstallerPath,
  mcVersion,
  forgeVersion,
  auth,
  ram,
  onProgress = () => {},
  onLog = () => {},
  onClose = () => {}
}) {
  if (forgeVersion) {
    const cacheCheck = invalidateStaleForgeCache(instanceDir, mcVersion, forgeVersion);
    if (cacheCheck.invalidated) {
      onLog(
        `[Forge] Cache antigo de version.json (${cacheCheck.previousId || 'corrompido'}) removido para atualizar para ${forgeVersion}.`
      );
    }
  }

  const forgeJvmArgs = extractForgeJvmArgs(forgeInstallerPath, instanceDir);

  const { Client } = require('minecraft-launcher-core');
  const launcher = new Client();

  let lastDebugError = '';
  let lastExitSignal = null;
  let lastExitCode = null;

  launcher.on('debug', (line) => {
    const text = redactSensitiveText(String(line || '').trim());
    if (text) {
      onLog(`[MCLC] ${text}`);
      if (text.includes('Failed to start') || text.includes("Couldn't start")) {
        lastDebugError = text;
      }
    }
  });

  launcher.on('data', (line) => {
    const text = redactSensitiveText(String(line || '').trimEnd());
    if (text) {
      onLog(text);
    }
  });

  launcher.on('progress', (e) => {
    const total = Number(e.total) || 1;
    const task = Number(e.task) || 0;
    const percent = Math.min(100, Math.max(0, Math.round((task / total) * 100)));
    onProgress({
      phase: 'minecraft',
      percent,
      message: `Preparando ${e.type || 'arquivos'} (${percent}%)...`
    });
  });

  launcher.on('close', (code) => {
    const finalCode =
      typeof code === 'number'
        ? code
        : typeof lastExitCode === 'number'
          ? lastExitCode
          : lastExitSignal === 'SIGKILL'
            ? 137
            : 1;
    onClose(finalCode, lastExitSignal);
  });

  const opts = {
    authorization: auth,
    root: instanceDir,
    version: {
      number: mcVersion,
      type: 'release'
    },
    forge: forgeInstallerPath,
    javaPath,
    memory: {
      max: ram.xmx,
      min: ram.xms
    },
    customArgs: [...getJvmArgs(), ...forgeJvmArgs],
    overrides: {
      detached: false,
      url: {
        mavenForge: 'https://maven.minecraftforge.net/'
      }
    }
  };

  onProgress({ phase: 'minecraft', percent: 15, message: 'Iniciando Minecraft Forge 1.20.1...' });

  const jvmEnv = getJvmEnv(process.platform, process.env);
  if (jvmEnv.MALLOC_ARENA_MAX && !process.env.MALLOC_ARENA_MAX) {
    process.env.MALLOC_ARENA_MAX = jvmEnv.MALLOC_ARENA_MAX;
  }

  const childProcess = await launcher.launch(opts);
  if (!childProcess) {
    throw new Error(
      lastDebugError || 'Não foi possível iniciar o processo do Minecraft (MCLC retornou nulo).'
    );
  }

  if (typeof childProcess.once === 'function') {
    childProcess.once('exit', (code, signal) => {
      if (signal) lastExitSignal = signal;
      if (typeof code === 'number') lastExitCode = code;
    });
  }

  return childProcess;
}

module.exports = {
  FORGE_MAVEN_BASE,
  buildForgeInstallerInfo,
  extractForgeJvmArgs,
  invalidateStaleForgeCache,
  ensureForgeInstaller,
  authenticateMicrosoft,
  refreshMicrosoftAuth,
  launchMinecraft
};
