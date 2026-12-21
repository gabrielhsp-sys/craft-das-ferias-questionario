'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, BrowserWindow, ipcMain, safeStorage, shell } = require('electron');

const { calculateRam } = require('./core/ram');
const {
  validateNick,
  createOfflineAuth,
  checkMicrosoftAvailability,
  redactSensitiveText
} = require('./core/auth');
const {
  parseManifestJson,
  isVersionBelow,
  needsSync,
  resolveLaunchSource,
  buildExitReport
} = require('./core/manifest');
const {
  readInstalledState,
  isInstanceInstalled,
  applyBundle,
  cleanupDownloadCaches
} = require('./core/sync');
const { ensureServerEntry } = require('./core/servers');
const { queryServerStatus } = require('./core/server-status');
const {
  getPaths,
  getManifestUrl,
  readUserConfig,
  writeUserConfig,
  fetchText,
  downloadFile,
  rotateLogFile
} = require('./config');
const { ensureJava17 } = require('./java');
const {
  ensureForgeInstaller,
  authenticateMicrosoft,
  refreshMicrosoftAuth,
  launchMinecraft
} = require('./minecraft');

const MAX_LOG_BUFFER = 250;
const LOG_FLUSH_MS = 250;
const PROGRESS_THROTTLE_MS = 100;
const RUNTIME_LOG_MAX_BYTES = 4 * 1024 * 1024;

const SECRET_CODEC = {
  isAvailable: () => {
    try {
      return Boolean(safeStorage && safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  },
  encryptString: (plain) => safeStorage.encryptString(plain),
  decryptString: (buf) => safeStorage.decryptString(buf)
};

// WSLg often fails GPU StagingBuffer SharedImage allocations and stalls software fallback.
if (process.platform === 'linux' && process.env.WSL_DISTRO_NAME) {
  app.disableHardwareAcceleration();
}

let mainWindow = null;
let paths = null;
let logStream = null;
let currentLogBytes = 0;
let logRotating = false;
let pendingRendererLogs = [];
let logFlushTimer = null;
let lastProgressSentAt = 0;
let currentManifest = null;
let currentManifestError = null;
let isLaunching = false;
let activeChild = null;
const recentLogs = [];

function formatError(err, fallback = 'Erro desconhecido.') {
  if (!err) return fallback;
  if (typeof err === 'string') {
    const code = err.trim();
    if (code === 'error.gui.closed') return 'Login cancelado — janela fechada antes de concluir.';
    if (code === 'error.auth.xsts.userNotFound') return 'Esta conta Microsoft não possui perfil Xbox Live/Minecraft.';
    if (code === 'error.auth.minecraft.profile') return 'Esta conta Microsoft não possui Minecraft Java Edition comprado.';
    return code || fallback;
  }
  if (typeof err === 'object') {
    if (typeof err.message === 'string' && err.message.trim()) return err.message.trim();
    if (typeof err.error === 'string' && err.error.trim()) return err.error.trim();
    try {
      const serialized = JSON.stringify(err);
      if (serialized && serialized !== '{}') return serialized;
    } catch {
      // ignore serialization failure
    }
  }
  return fallback;
}

function flushRendererLogs() {
  logFlushTimer = null;
  if (!pendingRendererLogs.length) return;
  const batch = pendingRendererLogs;
  pendingRendererLogs = [];
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.webContents.send('launcher:log', batch);
  }
}

function rotateActiveLogIfNeeded() {
  if (!paths || !logStream || logRotating || currentLogBytes <= RUNTIME_LOG_MAX_BYTES) return;
  logRotating = true;
  try {
    try {
      logStream.end();
    } catch {
      // ignore end error
    }
    const res = rotateLogFile(paths.logFile, RUNTIME_LOG_MAX_BYTES);
    logStream = fs.createWriteStream(paths.logFile, { flags: 'a', encoding: 'utf8' });
    currentLogBytes = res.rotated ? 0 : fs.existsSync(paths.logFile) ? fs.statSync(paths.logFile).size : 0;
    if (res.rotated) {
      const marker = `[${new Date().toISOString()}] [Launcher] Log rotacionado automaticamente em execução (> 4 MB).\n`;
      logStream.write(marker);
      currentLogBytes += Buffer.byteLength(marker, 'utf8');
    }
  } catch {
    // Never crash launcher on log rotation failure
  } finally {
    logRotating = false;
  }
}

function appendLog(line) {
  const stamped = `[${new Date().toISOString()}] ${redactSensitiveText(line)}`;
  recentLogs.push(stamped);
  if (recentLogs.length > MAX_LOG_BUFFER) {
    recentLogs.shift();
  }

  if (logStream) {
    try {
      const chunk = `${stamped}\n`;
      logStream.write(chunk);
      currentLogBytes += Buffer.byteLength(chunk, 'utf8');
      rotateActiveLogIfNeeded();
    } catch {
      // Never crash the launcher because of a log write error
    }
  }

  pendingRendererLogs.push(stamped);
  if (pendingRendererLogs.length > MAX_LOG_BUFFER) {
    pendingRendererLogs = pendingRendererLogs.slice(-MAX_LOG_BUFFER);
  }
  if (!logFlushTimer) {
    logFlushTimer = setTimeout(flushRendererLogs, LOG_FLUSH_MS);
  }
}

function sendToRenderer(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (channel === 'launcher:progress' && payload && payload.percent < 100) {
    const now = Date.now();
    if (now - lastProgressSentAt < PROGRESS_THROTTLE_MS) return;
    lastProgressSentAt = now;
  }
  mainWindow.webContents.send(channel, payload);
}

function resolveDevManifestPath() {
  if (app.isPackaged) return '';
  return path.resolve(__dirname, '..', '..', 'modpack', 'out', 'manifest.json');
}

async function loadRemoteManifest(userConfig) {
  const url = getManifestUrl(userConfig, { devManifestPath: resolveDevManifestPath() });
  appendLog(`Consultando manifesto em ${url}`);
  try {
    const raw = await fetchText(url, { timeoutMs: 12000 });
    const manifest = parseManifestJson(raw);
    currentManifest = manifest;
    currentManifestError = null;
    appendLog(`Manifesto carregado: v${manifest.packVersion} (MC ${manifest.mcVersion} / Forge ${manifest.forgeVersion})`);
    return { manifest, error: null, url };
  } catch (err) {
    currentManifest = null;
    currentManifestError = formatError(err, 'Falha ao consultar manifesto remoto.');
    appendLog(`Aviso ao carregar manifesto: ${currentManifestError}`);
    return { manifest: null, error: currentManifestError, url };
  }
}

function buildStateSnapshot(userConfig) {
  const installedState = readInstalledState(paths.instanceDir);
  const installed = isInstanceInstalled(paths.instanceDir);
  const manualMb = userConfig.ramMode === 'manual' ? userConfig.ramMb : null;
  const ramInfo = calculateRam(os.totalmem(), manualMb);
  const msStatus = checkMicrosoftAvailability(currentManifest);
  const updateAvailable = currentManifest ? needsSync(currentManifest, installedState) : false;
  const launcherVersion = app.getVersion();
  const launcherOutdated = Boolean(
    currentManifest &&
      currentManifest.minLauncherVersion &&
      isVersionBelow(launcherVersion, currentManifest.minLauncherVersion)
  );

  return {
    config: {
      authMode: userConfig.authMode,
      nick: userConfig.nick,
      ramMode: userConfig.ramMode,
      ramMb: userConfig.ramMb,
      hideOnLaunch: userConfig.hideOnLaunch !== false,
      microsoftProfile: userConfig.microsoftAuth ? userConfig.microsoftAuth.profile : null
    },
    manifest: currentManifest,
    manifestError: currentManifestError,
    manifestUrl: getManifestUrl(userConfig, { devManifestPath: resolveDevManifestPath() }),
    installedState,
    installed,
    updateAvailable,
    launcherVersion,
    launcherOutdated,
    ramInfo,
    microsoft: msStatus,
    isLaunching,
    isRunning: Boolean(activeChild),
    logPath: paths.logFile,
    instanceDir: paths.instanceDir,
    platform: process.platform
  };
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1020,
    height: 640,
    minWidth: 880,
    minHeight: 580,
    backgroundColor: '#131110',
    autoHideMenuBar: true,
    show: process.env.CRAFT_SMOKE_TEST !== '1',
    title: 'Craft das Férias — Launcher',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

function registerIpcHandlers() {
  ipcMain.handle('launcher:get-initial-state', async () => {
    const userConfig = readUserConfig(paths.configFile, SECRET_CODEC);
    await loadRemoteManifest(userConfig);
    return buildStateSnapshot(userConfig);
  });

  ipcMain.handle('launcher:refresh-manifest', async () => {
    const userConfig = readUserConfig(paths.configFile, SECRET_CODEC);
    await loadRemoteManifest(userConfig);
    return buildStateSnapshot(userConfig);
  });

  ipcMain.handle('launcher:save-settings', async (_event, patch) => {
    const safePatch = {};
    if (patch && typeof patch === 'object') {
      if (patch.authMode === 'offline' || patch.authMode === 'microsoft') {
        safePatch.authMode = patch.authMode;
      }
      if (typeof patch.nick === 'string') {
        const trimmed = patch.nick.trim();
        if (trimmed === '' || validateNick(trimmed).valid) {
          safePatch.nick = trimmed;
        }
      }
      if (patch.ramMode === 'auto' || patch.ramMode === 'manual') {
        safePatch.ramMode = patch.ramMode;
      }
      if (patch.ramMb !== undefined) {
        if (patch.ramMb === null) {
          safePatch.ramMb = null;
        } else {
          const clamped = calculateRam(os.totalmem(), Number(patch.ramMb));
          safePatch.ramMb = clamped.allocatedMb;
        }
      }
      if (typeof patch.hideOnLaunch === 'boolean') {
        safePatch.hideOnLaunch = patch.hideOnLaunch;
      }
    }
    const updated = writeUserConfig(paths.configFile, safePatch, SECRET_CODEC);
    return buildStateSnapshot(updated);
  });

  ipcMain.handle('launcher:login-microsoft', async () => {
    const availability = checkMicrosoftAvailability(currentManifest);
    if (!availability.available) {
      return {
        ok: false,
        error: availability.reason
      };
    }

    try {
      appendLog('Abrindo janela de autenticação Microsoft (msmc)...');
      const result = await authenticateMicrosoft({ azureClientId: availability.clientId });
      const updated = writeUserConfig(
        paths.configFile,
        {
          authMode: 'microsoft',
          microsoftAuth: result
        },
        SECRET_CODEC
      );
      appendLog(`Conta Microsoft conectada: ${result.profile.name}`);
      return {
        ok: true,
        state: buildStateSnapshot(updated)
      };
    } catch (err) {
      const message = formatError(err, 'Falha no login Microsoft.');
      appendLog(`Erro no login Microsoft: ${message}`);
      return {
        ok: false,
        error: message
      };
    }
  });

  ipcMain.handle('launcher:logout-microsoft', async () => {
    const updated = writeUserConfig(
      paths.configFile,
      {
        authMode: 'offline',
        microsoftAuth: null
      },
      SECRET_CODEC
    );
    return { ok: true, state: buildStateSnapshot(updated) };
  });

  ipcMain.handle('launcher:open-logs-folder', async () => {
    fs.mkdirSync(paths.logsDir, { recursive: true });
    await shell.openPath(paths.logsDir);
    return { ok: true };
  });

  ipcMain.handle('launcher:open-instance-folder', async () => {
    fs.mkdirSync(paths.instanceDir, { recursive: true });
    await shell.openPath(paths.instanceDir);
    return { ok: true };
  });

  ipcMain.handle('launcher:get-recent-logs', async () => {
    return {
      logPath: paths.logFile,
      lines: [...recentLogs]
    };
  });

  ipcMain.handle('launcher:get-server-status', async () => {
    const installedState = readInstalledState(paths.instanceDir);
    const serverAddress =
      (currentManifest && currentManifest.serverAddress) ||
      (installedState && installedState.serverAddress) ||
      '';
    if (!serverAddress) {
      return { online: false, unconfigured: true };
    }
    return queryServerStatus(serverAddress, { timeoutMs: 3500 });
  });

  ipcMain.handle('launcher:play', async (_event, payload = {}) => {
    if (isLaunching || activeChild) {
      return { ok: false, error: 'O jogo já está iniciando ou em execução.' };
    }

    isLaunching = true;
    sendToRenderer('launcher:status', { isLaunching: true, isRunning: false });

    try {
      let userConfig = readUserConfig(paths.configFile, SECRET_CODEC);
      const authMode = payload.authMode === 'microsoft' ? 'microsoft' : 'offline';
      const nick = typeof payload.nick === 'string' ? payload.nick.trim() : userConfig.nick;

      // 1. Validate offline nick upfront before any network or disk work
      let mclcAuth;
      if (authMode === 'offline') {
        const nickCheck = validateNick(nick);
        if (!nickCheck.valid) {
          throw new Error(nickCheck.error);
        }
        mclcAuth = createOfflineAuth(nickCheck.nick);
        userConfig = writeUserConfig(
          paths.configFile,
          { authMode: 'offline', nick: nickCheck.nick },
          SECRET_CODEC
        );
        appendLog(`Autenticação offline pronta para "${nickCheck.nick}" (${mclcAuth.uuid}).`);
      }

      // 2. Refresh manifest if missing; support offline play when already installed
      if (!currentManifest) {
        await loadRemoteManifest(userConfig);
      }

      let installedState = readInstalledState(paths.instanceDir);
      const alreadyInstalled = isInstanceInstalled(paths.instanceDir);
      const launchSource = resolveLaunchSource({
        manifest: currentManifest,
        installed: alreadyInstalled,
        manifestError: currentManifestError
      });

      if (!launchSource.ok) {
        throw new Error(launchSource.error);
      }

      // 3. Resolve Microsoft auth after manifest/offline source is known
      if (authMode === 'microsoft') {
        if (currentManifest) {
          const msAvail = checkMicrosoftAvailability(currentManifest);
          if (!msAvail.available) {
            throw new Error(msAvail.reason);
          }
          if (!userConfig.microsoftAuth || !userConfig.microsoftAuth.mclcAuth) {
            throw new Error('Clique em "Entrar com Microsoft" antes de jogar no modo Microsoft.');
          }
          mclcAuth = userConfig.microsoftAuth.mclcAuth;
          // Refresh token if near expiration and refresh token is available
          const refreshToken = mclcAuth.meta && mclcAuth.meta.refresh;
          const exp = mclcAuth.meta && mclcAuth.meta.exp;
          if (refreshToken && exp && Date.now() > exp - 60000) {
            appendLog('Renovando token Microsoft...');
            const refreshed = await refreshMicrosoftAuth({
              azureClientId: msAvail.clientId,
              refreshToken
            });
            userConfig = writeUserConfig(paths.configFile, { microsoftAuth: refreshed }, SECRET_CODEC);
            mclcAuth = refreshed.mclcAuth;
          }
          appendLog(`Autenticação Microsoft pronta para "${mclcAuth.name}".`);
        } else {
          // Offline mode with alreadyInstalled === true: reuse saved Microsoft session without refreshing
          if (!userConfig.microsoftAuth || !userConfig.microsoftAuth.mclcAuth) {
            throw new Error(
              'Sem conexão para entrar com Microsoft. Conecte-se à internet ou use o modo Nick (Offline).'
            );
          }
          mclcAuth = userConfig.microsoftAuth.mclcAuth;
          appendLog(`Modo offline: reutilizando sessão Microsoft salva de "${mclcAuth.name}".`);
        }
      }

      let activeMcVersion = (installedState && installedState.mcVersion) || '1.20.1';
      let activeForgeVersion = (installedState && installedState.forgeVersion) || '47.4.0';
      let activeServerAddress = (installedState && installedState.serverAddress) || '';

      // 4. Sync modpack if online and instance is missing or version/hash changed
      if (currentManifest) {
        activeMcVersion = currentManifest.mcVersion;
        activeForgeVersion = currentManifest.forgeVersion;
        activeServerAddress = currentManifest.serverAddress;

        if (!alreadyInstalled || needsSync(currentManifest, installedState)) {
          fs.mkdirSync(paths.cacheDir, { recursive: true });
          const zipFile = path.join(paths.cacheDir, `bundle-${currentManifest.packVersion}.zip`);

          sendToRenderer('launcher:progress', {
            phase: 'download',
            percent: 5,
            message: `Baixando ATM 9 - No Frills v${currentManifest.packVersion}...`
          });

          await downloadFile(currentManifest.bundleUrl, zipFile, {
            onProgress: ({ percent }) => {
              sendToRenderer('launcher:progress', {
                phase: 'download',
                percent: Math.max(5, Math.min(95, percent)),
                message: `Baixando modpack v${currentManifest.packVersion} (${percent}%)...`
              });
            }
          });

          const syncResult = await applyBundle({
            zipPath: zipFile,
            expectedSha256: currentManifest.bundleSha256,
            instanceDir: paths.instanceDir,
            packVersion: currentManifest.packVersion,
            mcVersion: currentManifest.mcVersion,
            forgeVersion: currentManifest.forgeVersion,
            serverAddress: currentManifest.serverAddress,
            onProgress: (ev) => sendToRenderer('launcher:progress', ev)
          });

          installedState = syncResult.state;
          appendLog(
            `Modpack v${currentManifest.packVersion} sincronizado. Atualizados: ${syncResult.updated.join(', ') || 'nenhum'}. Preservados: ${syncResult.skippedExisting.join(', ') || 'saves/mapas'}.`
          );
        } else {
          appendLog(`Modpack v${currentManifest.packVersion} já está atualizado.`);
        }

        const removedCaches = cleanupDownloadCaches(paths.cacheDir);
        if (removedCaches.length) {
          appendLog(`Cache limpo automaticamente: ${removedCaches.join(', ')}.`);
        }
      } else {
        appendLog('Modo offline ativo: usando instância local já instalada.');
        sendToRenderer('launcher:progress', {
          phase: 'offline',
          percent: 25,
          message: 'Sem conexão com o manifesto — iniciando instância local...'
        });
      }

      // 4. Pre-configure server in servers.dat
      if (activeServerAddress) {
        ensureServerEntry(paths.instanceDir, activeServerAddress, 'Craft das Férias');
        appendLog(`Servidor pré-configurado em servers.dat: ${activeServerAddress}`);
      }

      // 5. Ensure isolated Java 17 runtime
      const javaPath = await ensureJava17({
        runtimeDir: paths.runtimeDir,
        cacheDir: paths.cacheDir,
        onProgress: (ev) => sendToRenderer('launcher:progress', ev)
      });
      appendLog(`Java 17 selecionado: ${javaPath}`);

      // 6. Ensure Forge 1.20.1 installer
      const forgeInstallerPath = await ensureForgeInstaller({
        mcVersion: activeMcVersion,
        forgeVersion: activeForgeVersion,
        cacheDir: paths.cacheDir,
        onProgress: (ev) => sendToRenderer('launcher:progress', ev)
      });
      appendLog(`Forge installer pronto: ${forgeInstallerPath}`);

      // 7. Compute safe RAM allocation
      const manualMb = userConfig.ramMode === 'manual' ? userConfig.ramMb : null;
      const ram = calculateRam(os.totalmem(), manualMb);
      appendLog(`Alocação de RAM: -Xmx${ram.xmx} -Xms${ram.xms} (total detectado: ${ram.totalGb} GB).`);
      if (ram.aboveSafeLimit) {
        appendLog(
          `AVISO OOM: ${ram.allocatedMb} MB está acima do teto seguro (${ram.safeMaxMb} MB) para ${ram.totalGb} GB — risco de fechamento pelo sistema operacional.`
        );
      }

      // 8. Launch Minecraft via MCLC
      let exitedEarly = false;
      const childProcess = await launchMinecraft({
        instanceDir: paths.instanceDir,
        javaPath,
        forgeInstallerPath,
        mcVersion: activeMcVersion,
        forgeVersion: activeForgeVersion,
        auth: mclcAuth,
        ram,
        onProgress: (ev) => sendToRenderer('launcher:progress', ev),
        onLog: (line) => appendLog(line),
        onClose: (exitCode, exitSignal) => {
          exitedEarly = true;
          activeChild = null;
          isLaunching = false;
          const sigNote = exitSignal ? ` (sinal ${exitSignal})` : '';
          appendLog(`Processo do Minecraft encerrado com código ${exitCode}${sigNote}.`);

          if (mainWindow && !mainWindow.isDestroyed()) {
            if (!mainWindow.isVisible()) {
              mainWindow.show();
            }
            mainWindow.focus();
            sendToRenderer('launcher:status', { isLaunching: false, isRunning: false });
            sendToRenderer('launcher:game-exit', buildExitReport(exitCode, recentLogs, paths.logFile, exitSignal));
          }
        }
      });

      if (exitedEarly || childProcess.exitCode !== null || childProcess.killed) {
        activeChild = null;
        isLaunching = false;
        return { ok: true, exitedEarly: true, state: buildStateSnapshot(userConfig) };
      }

      activeChild = childProcess;
      isLaunching = false;
      sendToRenderer('launcher:status', { isLaunching: false, isRunning: true });
      sendToRenderer('launcher:progress', {
        phase: 'running',
        percent: 100,
        message: 'Minecraft em execução!'
      });

      // Hide launcher window while playing to save RAM on 12 GB laptops (AD-1)
      if (userConfig.hideOnLaunch !== false && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.hide();
      }

      return { ok: true, state: buildStateSnapshot(userConfig) };
    } catch (err) {
      isLaunching = false;
      activeChild = null;
      const message = formatError(err, 'Erro desconhecido ao iniciar o Minecraft.');
      appendLog(`ERRO no launch: ${message}`);
      sendToRenderer('launcher:status', { isLaunching: false, isRunning: false });
      return {
        ok: false,
        error: message,
        tailLogs: recentLogs.slice(-30),
        logPath: paths.logFile
      };
    }
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      if (!mainWindow.isVisible()) mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    paths = getPaths(app.getPath('userData'));
    fs.mkdirSync(paths.logsDir, { recursive: true });
    rotateLogFile(paths.logFile);
    currentLogBytes = fs.existsSync(paths.logFile) ? fs.statSync(paths.logFile).size : 0;
    logStream = fs.createWriteStream(paths.logFile, { flags: 'a', encoding: 'utf8' });
    logStream.on('error', () => {
      logStream = null;
    });
    registerIpcHandlers();
    mainWindow = createWindow();

    if (process.env.CRAFT_SMOKE_TEST === '1') {
      mainWindow.webContents.once('did-finish-load', async () => {
        try {
          const ok = await mainWindow.webContents.executeJavaScript(
            'Boolean(window.craftLauncher && window.CraftPixel && document.getElementById("playBtn"))'
          );
          if (!ok) {
            console.error('Smoke test failed: renderer globals or playBtn missing');
            app.exit(1);
            return;
          }
          console.log('ELECTRON_SMOKE_OK');
          app.exit(0);
        } catch (err) {
          console.error('Smoke test error:', err);
          app.exit(1);
        }
      });
      mainWindow.webContents.once('did-fail-load', (_e, code, desc) => {
        console.error(`Smoke test load failed: ${code} ${desc}`);
        app.exit(1);
      });
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow();
      }
    });
  });
}

app.on('before-quit', () => {
  if (logFlushTimer) {
    clearTimeout(logFlushTimer);
    logFlushTimer = null;
  }
  if (logStream) {
    try {
      logStream.end();
    } catch {
      // ignore
    }
    logStream = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
