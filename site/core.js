/*
 * Funções puras do questionário: validação, progresso, etapas, payload e
 * envio. Nada aqui toca no DOM; app.js usa no navegador e
 * tests/core.test.js usa no Node.
 *
 * Hardware não é detectado: o navegador mente (o Firefox devolve uma placa
 * genérica de propósito e nenhum navegador diz a RAM direito). A pessoa
 * escreve ou escolhe.
 */
(function (root) {
  var VERSION = "questionario-v2";
  // Chave nova: o estado salvo da v1 (com o hardware chutado errado) não volta.
  var STORAGE_KEY = "craft-das-ferias:v2";
  var LOCAL_COPY_KEY = "craft-das-ferias:v2:envios";
  var STATE_VERSION = 2;
  var DEFAULT_TIMEOUT_MS = 20000;

  // ------------------------------------------------------------ telas

  // Uma tela "group" tem vários campos; as outras são o próprio campo.
  function screenFields(screen) {
    return screen && screen.type === "group" ? screen.fields || [] : [screen];
  }

  // Serve para tela e para campo de um group.
  function isVisible(item, answers) {
    var rule = item && item.showIf;
    if (!rule) return true;
    var value = (answers || {})[rule.id];
    if (rule.in) return rule.in.indexOf(value) !== -1;
    if (rule.notIn) return value !== undefined && value !== null && value !== "" && rule.notIn.indexOf(value) === -1;
    return true;
  }

  function visibleScreens(questions, answers) {
    return (questions || []).filter(function (s) { return isVisible(s, answers); });
  }

  function visibleFields(screen, answers) {
    return screenFields(screen).filter(function (f) { return f === screen || isVisible(f, answers); });
  }

  function isEmpty(value) {
    if (value === undefined || value === null) return true;
    if (Array.isArray(value)) return value.length === 0;
    return String(value).trim() === "";
  }

  var MESSAGES = {
    choice: "Escolha uma opção para continuar.",
    multi: "Marque pelo menos uma opção.",
    text: "Escreva alguma coisa aqui (pode ser curtinho)."
  };

  function validateScreen(screen, answers) {
    var errors = {};
    var first = null;
    answers = answers || {};
    visibleFields(screen, answers).forEach(function (field) {
      if (!field || !field.required) return;
      if (isEmpty(answers[field.id])) {
        errors[field.id] = field.errorMessage || MESSAGES[field.type] || MESSAGES.text;
        if (first === null) first = field.id;
      }
    });
    return { valid: first === null, errors: errors, firstInvalid: first };
  }

  // Marca ou desmarca uma opção de múltipla escolha. Devolve a lista nova
  // (não mexe na antiga). Opção exclusive ("Ainda não sei") desmarca as outras.
  function toggleMulti(field, list, value) {
    var options = (field && field.options) || [];
    var out = Array.isArray(list) ? list.slice() : [];
    var i = out.indexOf(value);
    if (i !== -1) {
      out.splice(i, 1);
      return out;
    }
    var opt = null;
    for (var k = 0; k < options.length; k++) if (options[k].value === value) opt = options[k];
    if (!opt) return out;
    if (opt.exclusive) return [value];
    out = out.filter(function (v) {
      return !options.some(function (o) { return o.exclusive && o.value === v; });
    });
    out.push(value);
    return out;
  }

  // ------------------------------------------------------------ etapas

  function stepIndex(steps, stepId) {
    for (var i = 0; i < (steps || []).length; i++) if (steps[i].id === stepId) return i;
    return -1;
  }

  function firstPendingScreen(questions, answers) {
    var list = visibleScreens(questions, answers);
    for (var i = 0; i < list.length; i++) {
      if (!validateScreen(list[i], answers).valid) return list[i];
    }
    return null;
  }

  // Números do painel do personagem (HUD) e da barra de abas.
  //   level    - etapa atual, começando em 1 (0 na abertura)
  //   overall  - telas já passadas / telas visíveis (0 a 1)
  //   required - obrigatórias respondidas / obrigatórias visíveis (0 a 1)
  //   step     - telas da etapa atual já passadas / telas da etapa (0 a 1)
  //   reachable - até que etapa dá para pular pela barra de abas (índice)
  function progressStats(questions, steps, state) {
    state = state || {};
    var answers = state.answers || {};
    var current = state.current || "intro";
    var list = visibleScreens(questions, answers);
    var total = list.length;

    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === current) idx = i;
    var finished = current === "review" || current === "done";
    var passed = finished ? total : Math.max(0, idx);

    var reqTotal = 0;
    var reqDone = 0;
    list.forEach(function (s) {
      visibleFields(s, answers).forEach(function (f) {
        if (!f.required) return;
        reqTotal++;
        if (!isEmpty(answers[f.id])) reqDone++;
      });
    });

    var stepId = idx !== -1 ? list[idx].step : finished ? "enviar" : null;
    var level = stepId ? stepIndex(steps, stepId) + 1 : 0;
    var inStep = list.filter(function (s) { return s.step === stepId; });
    var stepPassed = finished ? inStep.length : inStep.indexOf(list[idx]);
    if (stepPassed < 0) stepPassed = 0;

    var pending = firstPendingScreen(questions, answers);
    var reachable = pending ? stepIndex(steps, pending.step) : (steps || []).length - 1;

    return {
      level: level,
      stepId: stepId,
      overall: total ? passed / total : 0,
      passed: passed,
      total: total,
      required: reqTotal ? reqDone / reqTotal : 0,
      requiredDone: reqDone,
      requiredTotal: reqTotal,
      step: inStep.length ? stepPassed / inStep.length : 0,
      reachable: reachable
    };
  }

  // ------------------------------------------------------------ progresso

  function createState() {
    return { v: STATE_VERSION, current: "intro", answers: {}, result: null, lastPayload: null };
  }

  function isPlainObject(x) {
    return !!x && typeof x === "object" && !Array.isArray(x);
  }

  // Lê o progresso salvo. Qualquer problema (nada salvo, JSON quebrado,
  // formato estranho, estado de outra versão, storage que lança erro)
  // recomeça limpo.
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
    if (!isPlainObject(data) || data.v !== STATE_VERSION || !isPlainObject(data.answers)) return createState();
    var state = createState();
    state.current = typeof data.current === "string" ? data.current : "intro";
    state.answers = data.answers;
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

  // Texto da opção, legível na planilha. Lista sai na ordem das opções.
  function labelFor(field, value) {
    if (isEmpty(value)) return "";
    var opts = field.options || [];
    function one(v) {
      for (var i = 0; i < opts.length; i++) if (opts[i].value === v) return opts[i].label;
      return String(v);
    }
    if (Array.isArray(value)) {
      var order = opts.map(function (o) { return o.value; });
      var sorted = value.slice().sort(function (a, b) {
        var ia = order.indexOf(a), ib = order.indexOf(b);
        return (ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib);
      });
      return sorted.map(one).join(", ");
    }
    if (field.type === "text") return String(value).trim();
    return one(value);
  }

  // Monta o que vai para a planilha: uma chave por pergunta, na ordem das
  // telas, com o texto da opção. Pergunta escondida ou sem resposta vai como
  // "" para a coluna existir desde o primeiro envio.
  function buildPayload(state, questions, opts) {
    opts = opts || {};
    var now = opts.now ? opts.now() : new Date();
    var answers = (state && state.answers) || {};
    var out = {};
    (questions || []).forEach(function (screen) {
      var screenOn = isVisible(screen, answers);
      screenFields(screen).forEach(function (field) {
        var on = screenOn && (field === screen || isVisible(field, answers));
        out[field.id] = on ? labelFor(field, answers[field.id]) : "";
      });
    });
    return {
      submittedAt: now.toISOString(),
      version: opts.version || VERSION,
      answers: out,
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

  var api = {
    VERSION: VERSION,
    STORAGE_KEY: STORAGE_KEY,
    LOCAL_COPY_KEY: LOCAL_COPY_KEY,
    screenFields: screenFields,
    isVisible: isVisible,
    visibleScreens: visibleScreens,
    visibleFields: visibleFields,
    isEmpty: isEmpty,
    validateScreen: validateScreen,
    toggleMulti: toggleMulti,
    stepIndex: stepIndex,
    firstPendingScreen: firstPendingScreen,
    progressStats: progressStats,
    createState: createState,
    loadProgress: loadProgress,
    saveProgress: saveProgress,
    labelFor: labelFor,
    buildPayload: buildPayload,
    filenameFor: filenameFor,
    saveLocalCopy: saveLocalCopy,
    submitAnswers: submitAnswers
  };
  root.CraftCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
