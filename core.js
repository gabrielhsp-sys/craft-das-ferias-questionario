/*
 * Funções puras do questionário: validação, progresso, payload, envio e
 * leitura do hardware. Nada aqui toca no DOM; app.js usa no navegador e
 * tests/core.test.js usa no Node.
 */
(function (root) {
  var VERSION = "questionario-v1";
  var STORAGE_KEY = "craft-ferias:progresso";
  var LOCAL_COPY_KEY = "craft-ferias:envios";
  var DEFAULT_TIMEOUT_MS = 20000;

  // ------------------------------------------------------------ telas

  // Uma tela de hardware tem vários campos; as outras são o próprio campo.
  function screenFields(screen) {
    return screen && screen.type === "hardware" ? screen.fields || [] : [screen];
  }

  function isVisible(screen, answers) {
    var rule = screen && screen.showIf;
    if (!rule) return true;
    var value = (answers || {})[rule.id];
    if (rule.in) return rule.in.indexOf(value) !== -1;
    if (rule.notIn) return value !== undefined && value !== null && value !== "" && rule.notIn.indexOf(value) === -1;
    return true;
  }

  function visibleScreens(questions, answers) {
    return (questions || []).filter(function (s) { return isVisible(s, answers); });
  }

  function isEmpty(value) {
    if (value === undefined || value === null) return true;
    if (Array.isArray(value)) return value.length === 0;
    return String(value).trim() === "";
  }

  var MESSAGES = {
    choice: "Escolha uma opção para continuar.",
    scale: "Escolha um lado, ou \"tanto faz\".",
    multi: "Marque pelo menos uma opção.",
    text: "Escreva alguma coisa aqui (pode ser curtinho)."
  };

  function validateScreen(screen, answers) {
    var errors = {};
    var first = null;
    answers = answers || {};
    screenFields(screen).forEach(function (field) {
      if (!field || !field.required) return;
      if (isEmpty(answers[field.id])) {
        errors[field.id] = MESSAGES[field.type] || MESSAGES.text;
        if (first === null) first = field.id;
      }
    });
    return { valid: first === null, errors: errors, firstInvalid: first };
  }

  // ------------------------------------------------------------ progresso

  function createState() {
    return { v: 1, current: "intro", answers: {}, prefilled: {}, detected: null, result: null, lastPayload: null };
  }

  function isPlainObject(x) {
    return !!x && typeof x === "object" && !Array.isArray(x);
  }

  // Lê o progresso salvo. Qualquer problema (nada salvo, JSON quebrado,
  // formato estranho, storage que lança erro) recomeça limpo.
  function loadProgress(storage, key) {
    var raw = null;
    try {
      raw = storage ? storage.getItem(key || STORAGE_KEY) : null;
    } catch (e) {
      raw = null;
    }
    if (!raw) return createState();
    var data;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return createState();
    }
    if (!isPlainObject(data) || data.v !== 1 || !isPlainObject(data.answers)) return createState();
    var state = createState();
    state.current = typeof data.current === "string" ? data.current : "intro";
    state.answers = data.answers;
    state.prefilled = isPlainObject(data.prefilled) ? data.prefilled : {};
    state.detected = isPlainObject(data.detected) ? data.detected : null;
    state.result = typeof data.result === "string" ? data.result : null;
    state.lastPayload = isPlainObject(data.lastPayload) ? data.lastPayload : null;
    return state;
  }

  function saveProgress(storage, state, key) {
    try {
      storage.setItem(key || STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ------------------------------------------------------------ payload

  function labelFor(field, value) {
    if (isEmpty(value)) return "";
    var opts = field.options || [];
    function one(v) {
      for (var i = 0; i < opts.length; i++) if (opts[i].value === v) return opts[i].label;
      return String(v);
    }
    if (Array.isArray(value)) return value.map(one).join(", ");
    if (field.type === "text") return String(value).trim();
    return one(value);
  }

  // Monta o que vai para a planilha: uma chave por pergunta, na ordem das
  // telas, com o texto da opção (legível na planilha). Pergunta escondida
  // ou sem resposta vai como "" para a coluna existir desde o primeiro envio.
  function buildPayload(state, questions, opts) {
    opts = opts || {};
    var now = opts.now ? opts.now() : new Date();
    var answers = (state && state.answers) || {};
    var out = {};
    (questions || []).forEach(function (screen) {
      var visible = isVisible(screen, answers);
      screenFields(screen).forEach(function (field) {
        out[field.id] = visible ? labelFor(field, answers[field.id]) : "";
      });
    });
    // O chute do navegador só descreve o PC do jogo se a pessoa respondeu dele.
    var detected = answers.no_pc_do_jogo === "sim" ? (state && state.detected) || {} : {};
    var prefilled = (state && state.prefilled) || {};
    var guessUntouched = Object.keys(out).filter(function (id) {
      return prefilled[id] === true && out[id] !== "";
    });
    return {
      submittedAt: now.toISOString(),
      version: opts.version || VERSION,
      answers: out,
      guessUntouched: guessUntouched.join(", "),
      detected: {
        gpu: detected.gpu || "",
        cpuThreads: detected.cpuThreads || "",
        ramGb: detected.ramGb || "",
        os: detected.os || "",
        mobile: detected.isMobile === true ? "sim" : detected.isMobile === false ? "não" : ""
      },
      userAgent: opts.userAgent || ""
    };
  }

  function filenameFor(payload) {
    var nick = String((payload && payload.answers && payload.answers.nick) || "resposta")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "resposta";
    var stamp = String((payload && payload.submittedAt) || "").slice(0, 10);
    return "craft-das-ferias-" + nick + (stamp ? "-" + stamp : "") + ".json";
  }

  // ------------------------------------------------------------ envio

  // Guarda cada envio (ou tentativa) neste navegador, para nada se perder.
  function saveLocalCopy(storage, payload, key) {
    try {
      var list = [];
      var raw = storage.getItem(key || LOCAL_COPY_KEY);
      if (raw) {
        try {
          var parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) list = parsed;
        } catch (e) { /* cópia antiga quebrada: começa outra lista */ }
      }
      list.push(payload);
      storage.setItem(key || LOCAL_COPY_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  // Devolve uma Promise com "sent", "saved-local" ou "failed". Nunca rejeita.
  // O Apps Script não responde com CORS: o POST vai em no-cors com text/plain
  // (sem preflight) e a resposta é opaca, então "não rejeitou" = enviado.
  function submitAnswers(payload, deps) {
    deps = deps || {};
    var config = deps.config || {};
    var url = typeof config.ENDPOINT_URL === "string" ? config.ENDPOINT_URL.trim() : "";
    if (deps.storage) saveLocalCopy(deps.storage, payload);
    if (!url) return Promise.resolve("saved-local");
    var doFetch = deps.fetch;
    if (typeof doFetch !== "function") return Promise.resolve("failed");

    var init = {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    };
    var timer = null;
    var Abort = deps.AbortController || (typeof AbortController !== "undefined" ? AbortController : null);
    if (Abort) {
      var controller = new Abort();
      init.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, deps.timeoutMs || DEFAULT_TIMEOUT_MS);
    }
    var p;
    try {
      p = Promise.resolve(doFetch(url, init));
    } catch (e) {
      p = Promise.reject(e);
    }
    return p.then(
      function () { if (timer) clearTimeout(timer); return "sent"; },
      function () { if (timer) clearTimeout(timer); return "failed"; }
    );
  }

  // ------------------------------------------------------------ hardware

  function cleanGpuName(name) {
    if (!name || typeof name !== "string") return null;
    var s = name.trim().replace(/, or similar$/i, "");
    // Chrome/Edge no Windows: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)"
    var angle = /^ANGLE \((.*)\)$/i.exec(s);
    if (angle) {
      var parts = angle[1].split(", ");
      s = parts.length >= 2 ? parts[1] : parts[0];
    }
    s = s
      .replace(/\s*\(0x[0-9a-f]+\)/ig, "")
      .replace(/\s+Direct3D.*$/i, "")
      .replace(/\s+OpenGL.*$/i, "")
      .replace(/\s+vs_\d.*$/i, "")
      .replace(/\s*\/PCIe\/SSE2$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    // Renderizador por software: o navegador não está usando a placa de verdade.
    if (!s || /swiftshader|llvmpipe|software|basic render/i.test(s)) return null;
    return s;
  }

  function ramOption(gb) {
    if (typeof gb !== "number" || !(gb > 0)) return null;
    if (gb <= 4) return "4";
    if (gb < 12) return "8";
    if (gb < 16) return "12";
    if (gb < 32) return "16";
    return "32";
  }

  function osOption(platform, userAgent) {
    var p = String(platform || "");
    var ua = String(userAgent || "");
    if (/android|iphone|ipad|ipod/i.test(p + " " + ua)) return null; // celular: não é o PC do jogo
    if (/windows|win32|win64/i.test(p) || /windows/i.test(ua)) return "windows";
    if (/mac/i.test(p) || /macintosh|mac os x/i.test(ua)) return "macos";
    if (/cros|chrome os/i.test(p + " " + ua)) return null; // Chromebook não está nas opções
    if (/linux/i.test(p) || /linux|x11/i.test(ua)) return "linux";
    return null;
  }

  function isMobileDevice(raw) {
    if (raw.mobile === true || raw.mobile === false) return raw.mobile;
    if (!raw.userAgent) return null;
    return /android|iphone|ipad|ipod|mobile/i.test(raw.userAgent);
  }

  // env = { navigator, document } (simulados nos testes). reader opcional
  // troca a leitura crua; por padrão usa hardware.js. Nunca lança erro.
  function parseHardware(env, reader) {
    var empty = { gpu: null, cpuThreads: null, ramGb: null, ram: null, os: null, isMobile: null };
    try {
      var read = reader;
      if (!read) {
        var hw = root.CraftHardware;
        if (!hw && typeof require === "function") hw = require("./hardware.js");
        read = hw && hw.readRaw;
      }
      if (typeof read !== "function") return empty;
      var raw = read(env) || {};
      return {
        gpu: cleanGpuName(raw.gpuRenderer),
        cpuThreads: typeof raw.cores === "number" ? raw.cores : null,
        ramGb: typeof raw.deviceMemory === "number" ? raw.deviceMemory : null,
        ram: ramOption(raw.deviceMemory),
        os: osOption(raw.platform, raw.userAgent),
        isMobile: isMobileDevice(raw)
      };
    } catch (e) {
      return empty;
    }
  }

  var api = {
    VERSION: VERSION,
    STORAGE_KEY: STORAGE_KEY,
    LOCAL_COPY_KEY: LOCAL_COPY_KEY,
    screenFields: screenFields,
    isVisible: isVisible,
    visibleScreens: visibleScreens,
    isEmpty: isEmpty,
    validateScreen: validateScreen,
    createState: createState,
    loadProgress: loadProgress,
    saveProgress: saveProgress,
    labelFor: labelFor,
    buildPayload: buildPayload,
    filenameFor: filenameFor,
    saveLocalCopy: saveLocalCopy,
    submitAnswers: submitAnswers,
    cleanGpuName: cleanGpuName,
    ramOption: ramOption,
    osOption: osOption,
    parseHardware: parseHardware
  };
  root.CraftCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
