(function () {
  'use strict';

  var NICK_REGEX = /^[A-Za-z0-9_]{3,16}$/;
  var api = window.craftLauncher;
  var pixel = window.CraftPixel;

  var state = null;
  var currentScene = 'vila';
  var animFrame = 0;
  var logLines = [];
  var crashAlertActive = false;

  // DOM elements
  var sceneCanvas = document.getElementById('sceneCanvas');
  var avatarCanvas = document.getElementById('avatarCanvas');
  var packBadge = document.getElementById('packBadge');
  var connectionBadge = document.getElementById('connectionBadge');
  var hudPlayerName = document.getElementById('hudPlayerName');
  var hudPlayerSub = document.getElementById('hudPlayerSub');
  var hudRamBadge = document.getElementById('hudRamBadge');
  var hudVersionBadge = document.getElementById('hudVersionBadge');

  var tabOffline = document.getElementById('tabOffline');
  var tabMicrosoft = document.getElementById('tabMicrosoft');
  var panelOffline = document.getElementById('panelOffline');
  var panelMicrosoft = document.getElementById('panelMicrosoft');

  var nickInput = document.getElementById('nickInput');
  var nickHint = document.getElementById('nickHint');
  var msConnectedBox = document.getElementById('msConnectedBox');
  var msLoginBox = document.getElementById('msLoginBox');
  var msProfileName = document.getElementById('msProfileName');
  var msLoginBtn = document.getElementById('msLoginBtn');
  var msLogoutBtn = document.getElementById('msLogoutBtn');
  var msHint = document.getElementById('msHint');

  var alertBanner = document.getElementById('alertBanner');
  var alertText = document.getElementById('alertText');
  var retryManifestBtn = document.getElementById('retryManifestBtn');

  var serverAddressValue = document.getElementById('serverAddressValue');
  var serverPlayersBadge = document.getElementById('serverPlayersBadge');
  var progressMessage = document.getElementById('progressMessage');
  var progressPercent = document.getElementById('progressPercent');
  var progressFill = document.getElementById('progressFill');
  var playBtn = document.getElementById('playBtn');
  var playBtnLabel = document.getElementById('playBtnLabel');

  var toggleSettingsBtn = document.getElementById('toggleSettingsBtn');
  var closeSettingsBtn = document.getElementById('closeSettingsBtn');
  var settingsDrawer = document.getElementById('settingsDrawer');
  var ramSummaryText = document.getElementById('ramSummaryText');
  var ramAutoCheck = document.getElementById('ramAutoCheck');
  var ramSlider = document.getElementById('ramSlider');
  var ramSliderLabel = document.getElementById('ramSliderLabel');
  var hideOnLaunchCheck = document.getElementById('hideOnLaunchCheck');
  var openInstanceBtn = document.getElementById('openInstanceBtn');
  var openLogsBtn = document.getElementById('openLogsBtn');
  var refreshBtn = document.getElementById('refreshBtn');
  var logPathLabel = document.getElementById('logPathLabel');
  var logViewer = document.getElementById('logViewer');

  function showAlert(message, kind, showRetry) {
    if (!message) {
      alertBanner.hidden = true;
      retryManifestBtn.hidden = true;
      return;
    }
    alertText.textContent = message;
    alertBanner.classList.toggle('is-warn', kind === 'warn');
    alertBanner.hidden = false;
    retryManifestBtn.hidden = !showRetry;
  }

  function setProgress(percent, message) {
    if (typeof message === 'string') {
      progressMessage.textContent = message;
    }
    if (typeof percent === 'number' && !Number.isNaN(percent)) {
      var clamped = Math.max(0, Math.min(100, Math.round(percent)));
      progressFill.style.width = clamped + '%';
      progressPercent.textContent = clamped > 0 ? clamped + '%' : '';
    }
  }

  function renderLogsIfOpen() {
    if (settingsDrawer.hidden) return;
    logViewer.textContent = logLines.length ? logLines.join('\n') : 'Aguardando eventos...';
    logViewer.scrollTop = logViewer.scrollHeight;
  }

  function appendLogLine(payload) {
    if (Array.isArray(payload)) {
      for (var i = 0; i < payload.length; i++) {
        logLines.push(payload[i]);
      }
      if (logLines.length > 250) {
        logLines = logLines.slice(-250);
      }
    } else if (typeof payload === 'string') {
      logLines.push(payload);
      if (logLines.length > 250) logLines.shift();
    }
    renderLogsIfOpen();
  }

  function validateNickLocal(raw) {
    var nick = String(raw || '').trim();
    if (!nick) {
      return { valid: false, error: 'Digite seu nick (3 a 16 caracteres).' };
    }
    if (!NICK_REGEX.test(nick)) {
      return { valid: false, error: 'Use 3 a 16 caracteres: apenas letras, números ou _.' };
    }
    return { valid: true, nick: nick };
  }

  function renderAvatar() {
    if (!pixel) return;
    var activeMode = state && state.config ? state.config.authMode : 'offline';
    var name =
      activeMode === 'microsoft' && state && state.config && state.config.microsoftProfile
        ? state.config.microsoftProfile.name
        : nickInput.value.trim();

    pixel.drawAvatar(avatarCanvas, name || 'Craft');
    hudPlayerName.textContent = name || 'Aventureiro';
    hudPlayerSub.textContent =
      activeMode === 'microsoft' ? 'Conta Microsoft (Original)' : 'Modo Nick (Offline)';
  }

  function setAuthModeUI(mode) {
    var isMs = mode === 'microsoft';
    tabOffline.classList.toggle('active', !isMs);
    tabOffline.setAttribute('aria-selected', String(!isMs));
    tabMicrosoft.classList.toggle('active', isMs);
    tabMicrosoft.setAttribute('aria-selected', String(isMs));
    panelOffline.hidden = isMs;
    panelMicrosoft.hidden = !isMs;
    renderAvatar();
  }

  function renderState(nextState) {
    state = nextState;
    if (!state) return;

    var cfg = state.config;
    var manifest = state.manifest;
    var ram = state.ramInfo;

    // Header & status pills
    var packVer =
      (manifest && manifest.packVersion) ||
      (state.installedState && state.installedState.packVersion) ||
      '0.2';
    var mcVer =
      (manifest && manifest.mcVersion) ||
      (state.installedState && state.installedState.mcVersion) ||
      '1.20.1';

    var launcherVer = state.launcherVersion || '';
    packBadge.textContent =
      'ATM 9 - No Frills • ' + mcVer + ' Forge' + (launcherVer ? ' • Launcher v' + launcherVer : '');
    hudVersionBadge.textContent = 'Pack v' + packVer;

    connectionBadge.classList.remove('is-ok', 'is-warn', 'is-err');
    if (manifest) {
      if (state.launcherOutdated) {
        connectionBadge.textContent = 'Launcher v' + manifest.minLauncherVersion + '+ necessário';
        connectionBadge.classList.add('is-warn');
      } else if (state.updateAvailable) {
        connectionBadge.textContent = state.installed
          ? 'Atualização v' + manifest.packVersion
          : 'Pronto para instalar';
        connectionBadge.classList.add('is-warn');
      } else {
        connectionBadge.textContent = 'Atualizado';
        connectionBadge.classList.add('is-ok');
      }
      if (!crashAlertActive) {
        if (state.launcherOutdated) {
          showAlert(
            'Seu launcher (v' +
              (launcherVer || '?') +
              ') está desatualizado para este modpack (pede v' +
              manifest.minLauncherVersion +
              '+). Baixe o novo instalador em Releases antes de jogar.',
            'warn',
            false
          );
        } else if (ram && ram.aboveSafeLimit) {
          showAlert(
            'RAM manual em ' +
              ram.allocatedMb +
              ' MB acima do teto seguro (' +
              (ram.safeMaxMb || ram.recommendedMb) +
              ' MB para ' +
              ram.totalGb +
              ' GB). Risco de fechar o jogo sozinho — ative "Automático seguro" em RAM e Logs.',
            'warn',
            false
          );
        } else {
          showAlert('', '', false);
        }
      }
    } else if (state.installed) {
      connectionBadge.textContent = 'Modo Offline';
      connectionBadge.classList.add('is-warn');
      if (!crashAlertActive) {
        showAlert(
          'Sem conexão com o manifesto remoto. Você ainda pode jogar usando a versão instalada localmente.',
          'warn',
          true
        );
      }
    } else {
      connectionBadge.textContent = 'Sem manifesto';
      connectionBadge.classList.add('is-err');
      if (!crashAlertActive) {
        showAlert(
          'Não foi possível baixar o manifesto do modpack (' +
            (state.manifestError || 'sem internet') +
            ').',
          'error',
          true
        );
      }
    }

    // Server display
    var srv =
      (manifest && manifest.serverAddress) ||
      (state.installedState && state.installedState.serverAddress) ||
      '';
    serverAddressValue.textContent = srv || 'Singleplayer pronto (IP pendente)';
    refreshServerStatus(srv);

    // Auth controls
    if (document.activeElement !== nickInput && cfg.nick) {
      nickInput.value = cfg.nick;
    }
    setAuthModeUI(cfg.authMode || 'offline');

    // Microsoft panel
    var msAvail = state.microsoft && state.microsoft.available;
    if (cfg.microsoftProfile) {
      msConnectedBox.hidden = false;
      msLoginBox.hidden = true;
      msProfileName.textContent = cfg.microsoftProfile.name;
    } else {
      msConnectedBox.hidden = true;
      msLoginBox.hidden = false;
      msLoginBtn.disabled = !msAvail;
      msHint.textContent = msAvail
        ? 'Autenticação oficial via janela segura da Microsoft.'
        : (state.microsoft && state.microsoft.reason) ||
          'Login Microsoft ainda não configurado; use a aba Nick (Offline).';
    }

    // RAM controls
    if (ram) {
      var gbAlloc = (ram.allocatedMb / 1024).toFixed(1).replace(/\.0$/, '');
      hudRamBadge.textContent = 'RAM: ' + gbAlloc + ' GB (' + ram.xmx + ')';
      var safeCap = ram.safeMaxMb || ram.recommendedMb;
      ramSummaryText.textContent =
        'Detectado: ' +
        ram.totalGb +
        ' GB no PC • Recomendado: ' +
        ram.recommendedMb +
        ' MB' +
        (ram.aboveSafeLimit
          ? ' • PERIGO OOM: acima de ' + safeCap + ' MB pode fechar o jogo!'
          : '.');

      ramSummaryText.classList.toggle('is-warn', Boolean(ram.aboveSafeLimit));
      ramAutoCheck.checked = cfg.ramMode !== 'manual';
      ramSlider.min = String(ram.minMb);
      ramSlider.max = String(ram.maxMb);
      ramSlider.step = String(ram.stepMb || 256);
      ramSlider.value = String(ram.allocatedMb);
      ramSlider.disabled = ramAutoCheck.checked;
      ramSliderLabel.textContent = ram.allocatedMb + ' MB';
    }

    hideOnLaunchCheck.checked = cfg.hideOnLaunch !== false;
    logPathLabel.textContent = state.logPath || '';

    updatePlayButtonState();
    renderAvatar();
  }

  function updatePlayButtonState() {
    var busy = Boolean(state && (state.isLaunching || state.isRunning));
    playBtn.disabled = busy;
    if (state && state.isRunning) {
      playBtnLabel.textContent = 'JOGANDO...';
    } else if (state && state.isLaunching) {
      playBtnLabel.textContent = 'PREPARANDO...';
    } else {
      playBtnLabel.textContent = 'JOGAR';
    }
  }

  function toggleSettings(forceOpen) {
    var willOpen = typeof forceOpen === 'boolean' ? forceOpen : settingsDrawer.hidden;
    settingsDrawer.hidden = !willOpen;
    toggleSettingsBtn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      renderLogsIfOpen();
    }
  }

  // Event listeners
  tabOffline.addEventListener('click', function () {
    setAuthModeUI('offline');
    if (api) api.saveSettings({ authMode: 'offline' }).then(renderState);
  });

  tabMicrosoft.addEventListener('click', function () {
    setAuthModeUI('microsoft');
    if (api) api.saveSettings({ authMode: 'microsoft' }).then(renderState);
  });

  nickInput.addEventListener('input', function () {
    var check = validateNickLocal(nickInput.value);
    nickInput.classList.toggle('is-invalid', Boolean(nickInput.value) && !check.valid);
    nickHint.classList.toggle('is-error', Boolean(nickInput.value) && !check.valid);
    nickHint.textContent =
      nickInput.value && !check.valid
        ? check.error
        : '3 a 16 caracteres: letras, números ou _ (sem espaços).';
    renderAvatar();
  });

  nickInput.addEventListener('blur', function () {
    if (!api) return;
    var check = validateNickLocal(nickInput.value);
    if (check.valid) {
      api.saveSettings({ nick: check.nick }).then(renderState);
    }
  });

  msLoginBtn.addEventListener('click', async function () {
    if (!api) return;
    msLoginBtn.disabled = true;
    var res = await api.loginMicrosoft();
    msLoginBtn.disabled = false;
    if (!res.ok) {
      var errText = res.error || 'Login Microsoft indisponível no momento.';
      msHint.textContent = errText;
      if (state && state.microsoft && state.microsoft.available) {
        showAlert(errText, 'warn', false);
      }
      return;
    }
    showAlert('', '', false);
    renderState(res.state);
  });

  msLogoutBtn.addEventListener('click', async function () {
    if (!api) return;
    var res = await api.logoutMicrosoft();
    if (res && res.state) renderState(res.state);
  });

  playBtn.addEventListener('click', async function () {
    if (!api || !state) return;
    logViewer.classList.remove('is-crash');

    var mode = state.config.authMode || 'offline';
    if (mode === 'offline') {
      var check = validateNickLocal(nickInput.value);
      if (!check.valid) {
        nickInput.classList.add('is-invalid');
        nickHint.classList.add('is-error');
        nickHint.textContent = check.error;
        showAlert(check.error, 'error', false);
        nickInput.focus();
        return;
      }
    }

    crashAlertActive = false;
    showAlert('', '', false);
    setProgress(5, 'Preparando inicialização...');

    var res = await api.play({
      authMode: mode,
      nick: nickInput.value.trim()
    });

    if (!res.ok) {
      setProgress(0, 'Não foi possível iniciar');
      showAlert(res.error || 'Erro ao iniciar o Minecraft.', 'error', !state.manifest);
      if (res.tailLogs && res.tailLogs.length) {
        logLines = res.tailLogs;
        logViewer.textContent = logLines.join('\n');
        logViewer.classList.add('is-crash');
        toggleSettings(true);
      }
    } else if (res.state && !res.exitedEarly) {
      renderState(res.state);
    }
  });

  retryManifestBtn.addEventListener('click', async function () {
    if (!api) return;
    setProgress(10, 'Consultando manifesto...');
    var next = await api.refreshManifest();
    setProgress(0, 'Pronto para jogar');
    renderState(next);
  });

  refreshBtn.addEventListener('click', async function () {
    if (!api) return;
    setProgress(15, 'Checando atualizações do modpack...');
    var next = await api.refreshManifest();
    setProgress(0, next.updateAvailable ? 'Atualização disponível!' : 'Modpack atualizado');
    renderState(next);
  });

  toggleSettingsBtn.addEventListener('click', function () {
    toggleSettings();
  });

  hudRamBadge.addEventListener('click', function () {
    toggleSettings(true);
  });

  closeSettingsBtn.addEventListener('click', function () {
    toggleSettings(false);
  });

  settingsDrawer.addEventListener('click', function (e) {
    if (e.target === settingsDrawer) {
      toggleSettings(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !settingsDrawer.hidden) {
      toggleSettings(false);
    }
  });

  ramAutoCheck.addEventListener('change', async function () {
    ramSlider.disabled = ramAutoCheck.checked;
    if (!api) return;
    var next = await api.saveSettings({
      ramMode: ramAutoCheck.checked ? 'auto' : 'manual',
      ramMb: ramAutoCheck.checked ? null : Number(ramSlider.value)
    });
    renderState(next);
  });

  ramSlider.addEventListener('input', function () {
    ramSliderLabel.textContent = ramSlider.value + ' MB';
  });

  ramSlider.addEventListener('change', async function () {
    if (!api || ramAutoCheck.checked) return;
    var next = await api.saveSettings({
      ramMode: 'manual',
      ramMb: Number(ramSlider.value)
    });
    renderState(next);
  });

  hideOnLaunchCheck.addEventListener('change', async function () {
    if (!api) return;
    var next = await api.saveSettings({ hideOnLaunch: hideOnLaunchCheck.checked });
    renderState(next);
  });

  openInstanceBtn.addEventListener('click', function () {
    if (api) api.openInstanceFolder();
  });

  openLogsBtn.addEventListener('click', function () {
    if (api) api.openLogsFolder();
  });

  // Scene selector chips
  var sceneChips = document.querySelectorAll('.scene-chip');
  sceneChips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      currentScene = chip.getAttribute('data-scene') || 'vila';
      sceneChips.forEach(function (c) {
        c.classList.toggle('active', c === chip);
      });
      if (pixel) pixel.drawScene(sceneCanvas, currentScene, animFrame);
    });
  });

  // Cena de fundo a ~15 FPS (suave para pixel art 320x180 sem pesar no software rendering/WSLg);
  // pausa com a janela oculta/sem foco, ajustes abertos ou jogo rodando.
  var SCENE_FRAME_MS = 180; // duração de 1 "frame" da cena (piscadas e passos)
  var SCENE_MIN_DELTA_MS = 1000 / 15;
  var reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function scenePaused() {
    return (
      document.hidden ||
      !settingsDrawer.hidden ||
      Boolean(state && (state.isLaunching || state.isRunning))
    );
  }

  function startSceneLoop() {
    if (!pixel) return;
    pixel.drawScene(sceneCanvas, currentScene, animFrame);
    if (reduceMotion || typeof window.requestAnimationFrame !== 'function') return;

    var lastTs = null;
    function tick(ts) {
      window.requestAnimationFrame(tick);
      if (scenePaused()) {
        // Ao voltar, a cena continua de onde parou em vez de pular.
        lastTs = null;
        return;
      }
      if (lastTs === null) {
        lastTs = ts;
        return;
      }
      var delta = ts - lastTs;
      if (delta < SCENE_MIN_DELTA_MS) return;
      lastTs = ts;
      animFrame += Math.min(delta, 250) / SCENE_FRAME_MS;
      pixel.drawScene(sceneCanvas, currentScene, animFrame);
    }
    window.requestAnimationFrame(tick);
  }

  var serverStatusPending = false;
  function refreshServerStatus(explicitServer) {
    if (!api || !serverPlayersBadge || typeof api.getServerStatus !== 'function') return;
    var srv =
      explicitServer !== undefined
        ? explicitServer
        : (state && state.manifest && state.manifest.serverAddress) ||
          (state && state.installedState && state.installedState.serverAddress) ||
          '';
    if (!srv) {
      serverPlayersBadge.hidden = true;
      return;
    }
    if (serverStatusPending) return;
    serverStatusPending = true;
    api
      .getServerStatus()
      .then(function (status) {
        serverPlayersBadge.classList.remove('is-ok', 'is-err');
        if (!status || status.unconfigured) {
          serverPlayersBadge.hidden = true;
          return;
        }
        serverPlayersBadge.hidden = false;
        if (status.online) {
          var count = Number(status.playersOnline) || 0;
          var max = Number(status.playersMax) || 0;
          serverPlayersBadge.textContent = max > 0 ? count + '/' + max + ' online' : count + ' online';
          serverPlayersBadge.classList.add('is-ok');
          if (Array.isArray(status.playerNames) && status.playerNames.length) {
            serverPlayersBadge.title = 'Online agora: ' + status.playerNames.join(', ');
          } else {
            serverPlayersBadge.title = count > 0 ? count + ' jogador(es) online' : 'Servidor online (ninguém jogando agora)';
          }
        } else {
          serverPlayersBadge.textContent = 'Offline';
          serverPlayersBadge.classList.add('is-err');
          serverPlayersBadge.title = status.error || 'Servidor indisponível';
        }
      })
      .catch(function () {
        // ignore transient IPC error
      })
      .finally(function () {
        serverStatusPending = false;
      });
  }

  // Subscribe to IPC events
  if (api) {
    api.onProgress(function (ev) {
      if (!ev) return;
      setProgress(ev.percent, ev.message);
    });

    api.onLog(function (line) {
      appendLogLine(line);
    });

    api.onStatusChange(function (status) {
      if (!state) return;
      state.isLaunching = Boolean(status.isLaunching);
      state.isRunning = Boolean(status.isRunning);
      updatePlayButtonState();
    });

    api.onGameExit(function (ev) {
      if (!ev) return;
      if (ev.crashed) {
        crashAlertActive = true;
        if (ev.oomKilled) {
          setProgress(0, 'O sistema encerrou o jogo (provável falta de memória)');
          showAlert(
            'O sistema encerrou o jogo, provável falta de memória (sinal ' +
              (ev.signal || ev.code) +
              '). Ative "Automático seguro" em RAM & Logs ou feche programas pesados.',
            'error',
            false
          );
        } else {
          setProgress(0, 'Minecraft fechou com erro (código ' + ev.code + ')');
          var oomTip =
            state && state.ramInfo && state.ramInfo.aboveSafeLimit
              ? ' Dica: sua RAM manual está acima do teto seguro — ative "Automático seguro".'
              : '';
          showAlert(
            'O Minecraft fechou com erro (código ' +
              ev.code +
              '). Confira as últimas linhas abaixo e o arquivo ' +
              (ev.logPath || 'launcher.log') +
              '.' +
              oomTip,
            'error',
            false
          );
        }
        if (Array.isArray(ev.tailLogs) && ev.tailLogs.length) {
          logLines = ev.tailLogs;
          logViewer.textContent = logLines.join('\n');
          logViewer.scrollTop = logViewer.scrollHeight;
        }
        logViewer.classList.add('is-crash');
        toggleSettings(true);
      } else if (ev.shutdownWarning) {
        setProgress(0, 'Jogo fechado com aviso no encerramento (código ' + ev.shutdownCode + ').');
        showAlert(
          'O jogo fechou ao encerrar com o código ' +
            ev.shutdownCode +
            '. Se houve falha ao salvar, confira o log em RAM & Logs.',
          'warn',
          false
        );
      } else {
        setProgress(0, 'Jogo encerrado normalmente.');
      }
    });

    api.getRecentLogs().then(function (data) {
      if (data && Array.isArray(data.lines) && data.lines.length) {
        logLines = data.lines;
        logViewer.textContent = logLines.join('\n');
      }
      if (data && data.logPath) {
        logPathLabel.textContent = data.logPath;
      }
    });

    api.getInitialState().then(renderState);

    window.setInterval(function () {
      if (document.hidden || (state && state.isRunning)) return;
      refreshServerStatus();
    }, 25000);
  }

  startSceneLoop();
})();
