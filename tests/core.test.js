// Testes do core, um por linha da matriz do plano. Rodar: node --test site/tests/
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const Core = require(path.join(__dirname, "..", "core.js"));
const QUESTIONS = require(path.join(__dirname, "..", "questions.js"));

function memoryStorage(initial) {
  const data = Object.assign({}, initial);
  return {
    data,
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
}

function filledState() {
  const state = Core.createState();
  state.answers = {
    nick: "Steve",
    conta_original: "sim",
    vai_jogar: "talvez",
    estilo_aventura_decoracao: "aventura",
    jogou_modpack: "nunca",
    dias: ["sab", "dom"],
    ram: "16"
  };
  return state;
}

// Navegador simulado para parseHardware.
function fakeEnv({ renderer, unmasked, ext = true, webgl = true, nav = {} } = {}) {
  const gl = {
    RENDERER: 0x1f01,
    getParameter(p) {
      if (p === 0x1f01) return renderer;
      if (p === 0x9246) return unmasked;
      return null;
    },
    getExtension(name) {
      if (name === "WEBGL_debug_renderer_info") return ext ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : null;
      return null;
    }
  };
  return {
    navigator: nav,
    document: {
      createElement: () => ({ getContext: () => (webgl ? gl : null) })
    }
  };
}

// ---------------------------------------------------------------- Envio normal

test("envio normal: POST no-cors em text/plain e resultado 'sent', com cópia local", async () => {
  const storage = memoryStorage();
  const calls = [];
  const fetch = (url, init) => { calls.push({ url, init }); return Promise.resolve({ type: "opaque" }); };
  const payload = Core.buildPayload(filledState(), QUESTIONS, { userAgent: "teste" });

  const result = await Core.submitAnswers(payload, {
    fetch,
    storage,
    config: { ENDPOINT_URL: "https://script.google.com/macros/s/abc/exec" }
  });

  assert.equal(result, "sent");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://script.google.com/macros/s/abc/exec");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.mode, "no-cors");
  assert.match(calls[0].init.headers["Content-Type"], /^text\/plain/);
  assert.deepEqual(JSON.parse(calls[0].init.body), payload);
  assert.equal(JSON.parse(storage.getItem(Core.LOCAL_COPY_KEY)).length, 1);
});

// ---------------------------------------------------------------- Sem endpoint

test("sem endpoint: 'saved-local' sem chamar fetch, resposta guardada", async () => {
  const storage = memoryStorage();
  let called = 0;
  const fetch = () => { called++; return Promise.resolve(); };
  const payload = Core.buildPayload(filledState(), QUESTIONS, {});

  for (const url of ["", "   ", undefined]) {
    const result = await Core.submitAnswers(payload, { fetch, storage, config: { ENDPOINT_URL: url } });
    assert.equal(result, "saved-local");
  }
  assert.equal(called, 0);
  assert.equal(JSON.parse(storage.getItem(Core.LOCAL_COPY_KEY)).length, 3);
});

// ---------------------------------------------------------------- Falha de rede

test("fetch rejeitado: 'failed' e as respostas continuam no storage", async () => {
  const storage = memoryStorage();
  const state = filledState();
  state.current = "review";
  Core.saveProgress(storage, state);
  const payload = Core.buildPayload(state, QUESTIONS, {});

  const result = await Core.submitAnswers(payload, {
    fetch: () => Promise.reject(new TypeError("Failed to fetch")),
    storage,
    config: { ENDPOINT_URL: "https://exemplo.invalid/exec" }
  });

  assert.equal(result, "failed");
  assert.deepEqual(Core.loadProgress(storage).answers, state.answers);
  const copies = JSON.parse(storage.getItem(Core.LOCAL_COPY_KEY));
  assert.equal(copies.length, 1);
  assert.equal(copies[0].answers.nick, "Steve");

  // fetch que lança na hora também vira 'failed', sem rejeitar
  const again = await Core.submitAnswers(payload, {
    fetch: () => { throw new Error("boom"); },
    storage,
    config: { ENDPOINT_URL: "https://exemplo.invalid/exec" }
  });
  assert.equal(again, "failed");
});

// ---------------------------------------------------------------- Obrigatória vazia

test("obrigatória vazia: tela inválida, com mensagem curta", () => {
  const nick = QUESTIONS.find((q) => q.id === "nick");
  for (const value of [undefined, "", "   "]) {
    const r = Core.validateScreen(nick, { nick: value });
    assert.equal(r.valid, false);
    assert.equal(r.firstInvalid, "nick");
    assert.ok(r.errors.nick && r.errors.nick.length > 5);
  }
  assert.equal(Core.validateScreen(nick, { nick: "Alex" }).valid, true);

  const dias = QUESTIONS.find((q) => q.id === "dias");
  assert.equal(Core.validateScreen(dias, { dias: [] }).valid, false);
  assert.equal(Core.validateScreen(dias, { dias: ["sab"] }).valid, true);

  const hw = QUESTIONS.find((q) => q.id === "hardware_mem");
  const r = Core.validateScreen(hw, { ram: "8" });
  assert.equal(r.valid, false);
  assert.equal(r.firstInvalid, "disco");
  assert.ok(r.errors.internet);
  assert.equal(r.errors.ram, undefined);

  const optional = QUESTIONS.find((q) => q.id === "recado");
  assert.equal(Core.validateScreen(optional, {}).valid, true);
});

// ---------------------------------------------------------------- Recarregar no meio

test("recarregar no meio: volta na mesma tela com as respostas; JSON corrompido recomeça limpo", () => {
  const storage = memoryStorage();
  const state = filledState();
  state.current = "estilo_facil_dificil";
  assert.equal(Core.saveProgress(storage, state), true);

  const back = Core.loadProgress(storage);
  assert.equal(back.current, "estilo_facil_dificil");
  assert.deepEqual(back.answers, state.answers);

  for (const bad of ["{nao é json", "null", "[]", '{"v":2,"answers":{}}', '{"v":1,"answers":"x"}']) {
    const broken = memoryStorage({ [Core.STORAGE_KEY]: bad });
    assert.deepEqual(Core.loadProgress(broken), Core.createState());
  }
  assert.deepEqual(Core.loadProgress(memoryStorage()), Core.createState());

  const throwing = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
  assert.deepEqual(Core.loadProgress(throwing), Core.createState());
  assert.equal(Core.saveProgress(throwing, state), false);
});

// ---------------------------------------------------------------- GPU escondida

test("navegador esconde a GPU ou não tem WebGL: gpu null, sem exceção", () => {
  // sem a extensão e RENDERER genérico (Chrome com a extensão bloqueada)
  assert.equal(Core.parseHardware(fakeEnv({ renderer: "WebKit WebGL", ext: false })).gpu, null);
  // sem WebGL
  assert.equal(Core.parseHardware(fakeEnv({ webgl: false })).gpu, null);
  // sem document (ambiente estranho)
  assert.equal(Core.parseHardware({ navigator: {} }).gpu, null);
  // getContext que lança erro
  const env = { navigator: {}, document: { createElement: () => ({ getContext() { throw new Error("blocked"); } }) } };
  assert.equal(Core.parseHardware(env).gpu, null);
  // tudo ausente
  assert.doesNotThrow(() => Core.parseHardware(undefined));
  assert.equal(Core.parseHardware(undefined).gpu, null);
  // renderizador por software não conta como placa
  assert.equal(Core.parseHardware(fakeEnv({ renderer: "WebKit WebGL", unmasked: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)" })).gpu, null);

  // e quando aparece, sai limpo
  assert.equal(
    Core.parseHardware(fakeEnv({ renderer: "WebKit WebGL", unmasked: "ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 (0x00001F82) Direct3D11 vs_5_0 ps_5_0, D3D11)" })).gpu,
    "NVIDIA GeForce GTX 1650"
  );
  assert.equal(Core.parseHardware(fakeEnv({ renderer: "NVIDIA GeForce GTX 980, or similar", ext: false })).gpu, "NVIDIA GeForce GTX 980");
  // Firefox no Windows
  assert.equal(
    Core.cleanGpuName("ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar"),
    "NVIDIA GeForce GTX 980"
  );
});

// ---------------------------------------------------------------- deviceMemory ausente

test("deviceMemory ausente (Firefox/Safari): RAM null; presente vira faixa", () => {
  const firefox = Core.parseHardware(fakeEnv({ nav: { hardwareConcurrency: 8, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0" } }));
  assert.equal(firefox.ram, null);
  assert.equal(firefox.ramGb, null);
  assert.equal(firefox.cpuThreads, 8);
  assert.equal(firefox.os, "windows");
  assert.equal(firefox.isMobile, false);

  const chrome = Core.parseHardware(fakeEnv({ nav: { deviceMemory: 8, userAgentData: { platform: "Windows", mobile: false } } }));
  assert.equal(chrome.ram, "8");
  assert.equal(Core.ramOption(4), "4");
  assert.equal(Core.ramOption(0.5), "4");
  assert.equal(Core.ramOption(32), "32");

  const phone = Core.parseHardware(fakeEnv({ nav: { deviceMemory: 4, userAgentData: { platform: "Android", mobile: true } } }));
  assert.equal(phone.isMobile, true);
  assert.equal(phone.os, null);
});

// ---------------------------------------------------------------- Responder de novo

test("dois envios do mesmo nick: dois payloads com submittedAt diferentes", async () => {
  const storage = memoryStorage();
  const sent = [];
  const fetch = (url, init) => { sent.push(JSON.parse(init.body)); return Promise.resolve({}); };
  const config = { ENDPOINT_URL: "https://script.google.com/macros/s/abc/exec" };
  const state = filledState();

  const first = Core.buildPayload(state, QUESTIONS, { now: () => new Date("2026-12-17T20:00:00.000Z") });
  const second = Core.buildPayload(state, QUESTIONS, { now: () => new Date("2026-12-17T20:05:00.000Z") });
  assert.equal(await Core.submitAnswers(first, { fetch, storage, config }), "sent");
  assert.equal(await Core.submitAnswers(second, { fetch, storage, config }), "sent");

  assert.equal(sent.length, 2);
  assert.equal(sent[0].answers.nick, sent[1].answers.nick);
  assert.notEqual(sent[0].submittedAt, sent[1].submittedAt);
  assert.equal(JSON.parse(storage.getItem(Core.LOCAL_COPY_KEY)).length, 2);
});

// ---------------------------------------------------------------- extras

test("payload: uma chave por pergunta na ordem das telas, com o texto das opções", () => {
  const payload = Core.buildPayload(filledState(), QUESTIONS, { userAgent: "UA", now: () => new Date("2026-12-17T10:00:00Z") });
  assert.equal(payload.version, Core.VERSION);
  assert.equal(payload.submittedAt, "2026-12-17T10:00:00.000Z");
  assert.equal(payload.userAgent, "UA");
  const keys = Object.keys(payload.answers);
  assert.equal(keys[0], "nick");
  assert.ok(keys.includes("placa_video") && keys.includes("recado"));
  assert.equal(payload.answers.conta_original, "Sim, tenho original");
  assert.equal(payload.answers.dias, "Sábado, Domingo");
  assert.equal(payload.answers.ram, "16 GB");
  assert.equal(payload.answers.quais_modpacks, ""); // escondida porque "nunca"
  assert.equal(Core.filenameFor(payload), "craft-das-ferias-Steve-2026-12-17.json");
});

test("perguntas sem jargão de modpack e com estrutura válida", () => {
  const banned = /\b(loader|forge|fabric|neoforge|quilt|tech mods?|tps|jvm|heap)\b/i;
  const ids = new Set();
  for (const screen of QUESTIONS) {
    assert.ok(screen.id && !ids.has(screen.id), "id único: " + screen.id);
    ids.add(screen.id);
    assert.ok(["choice", "multi", "text", "scale", "hardware"].includes(screen.type), screen.id);
    for (const field of Core.screenFields(screen)) {
      if (field !== screen) {
        assert.ok(!ids.has(field.id), "id único: " + field.id);
        ids.add(field.id);
      }
      const texts = [screen.title, screen.help, field.label, field.help, field.placeholder]
        .concat((field.options || []).flatMap((o) => [o.label, o.hint]));
      for (const t of texts) if (t) assert.doesNotMatch(t, banned, "jargão em " + field.id + ": " + t);
      if (field.type === "scale") assert.equal(field.options.length, 3);
    }
  }
});

test("payload: chute do navegador não conferido vira uma coluna", () => {
  const state = filledState();
  state.answers.no_pc_do_jogo = "sim";
  state.answers.sistema = "windows";
  state.answers.placa_video = "GTX 1650";
  state.prefilled = { ram: true, sistema: false, placa_video: true, processador: true };
  const payload = Core.buildPayload(state, QUESTIONS, {});
  assert.equal(payload.guessUntouched, "placa_video, ram"); // ordem das telas; processador vazio fica de fora
  state.prefilled = {};
  assert.equal(Core.buildPayload(state, QUESTIONS, {}).guessUntouched, "");
});

test("payload: detecção só vai quando a pessoa respondeu do PC do jogo", () => {
  const state = filledState();
  state.detected = { gpu: "Adreno 640", cpuThreads: 8, ramGb: 4, os: null, isMobile: true };
  for (const v of ["nao", undefined]) {
    state.answers.no_pc_do_jogo = v;
    assert.deepEqual(Core.buildPayload(state, QUESTIONS, {}).detected, { gpu: "", cpuThreads: "", ramGb: "", os: "", mobile: "" });
  }
  state.answers.no_pc_do_jogo = "sim";
  const d = Core.buildPayload(state, QUESTIONS, {}).detected;
  assert.equal(d.gpu, "Adreno 640");
  assert.equal(d.cpuThreads, 8);
});
