// Testes do core, um por linha da matriz do plano v2. Rodar: node --test site/tests/
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const SITE = path.join(__dirname, "..");
const Core = require(path.join(SITE, "core.js"));
const QUESTIONS = require(path.join(SITE, "questions.js"));
const Pixel = require(path.join(SITE, "pixelart.js"));
const STEPS = QUESTIONS.STEPS;

function memoryStorage(initial) {
  const data = Object.assign({}, initial);
  return {
    data,
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; }
  };
}

function screen(id) { return QUESTIONS.find((q) => q.id === id); }

function filledState() {
  const state = Core.createState();
  state.answers = {
    nick: "Steve",
    conta_original: "sim",
    vai_jogar: "talvez",
    estilos: ["magia"],
    jogou_modpack: "nunca",
    dias: ["sab", "dom"],
    ram: "16"
  };
  return state;
}

// ---------------------------------------------------------------- Vários estilos

test("vários estilos: magia, exploração e terror viram os três rótulos no payload", () => {
  const field = screen("estilos");
  let list = [];
  for (const v of ["magia", "exploracao", "terror"]) list = Core.toggleMulti(field, list, v);
  assert.deepEqual(list, ["magia", "exploracao", "terror"]);

  const state = filledState();
  state.answers.estilos = list;
  const payload = Core.buildPayload(state, QUESTIONS, {});
  // sai na ordem dos cards, legível na planilha
  assert.equal(payload.answers.estilos, "Exploração, Magia, Terror");
  assert.equal(Core.validateScreen(field, state.answers).valid, true);
});

// ---------------------------------------------------------------- Nenhum estilo

test("nenhum estilo: a tela não passa e a mensagem é curta", () => {
  const field = screen("estilos");
  for (const value of [undefined, []]) {
    const r = Core.validateScreen(field, { estilos: value });
    assert.equal(r.valid, false);
    assert.equal(r.firstInvalid, "estilos");
    assert.ok(r.errors.estilos.length > 5 && r.errors.estilos.length < 60, r.errors.estilos);
    assert.match(r.errors.estilos, /pelo menos um/i);
  }
});

// ---------------------------------------------------------------- Desmarcar

test("desmarcar: marcar e desmarcar o mesmo card tira ele da lista", () => {
  const field = screen("estilos");
  const once = Core.toggleMulti(field, ["terror"], "magia");
  assert.deepEqual(once, ["terror", "magia"]);
  const twice = Core.toggleMulti(field, once, "magia");
  assert.deepEqual(twice, ["terror"]);
  assert.deepEqual(once, ["terror", "magia"], "não mexe na lista antiga");
  assert.deepEqual(Core.toggleMulti(field, ["magia"], "magia"), []);

  const state = filledState();
  state.answers.estilos = Core.toggleMulti(field, ["magia"], "magia");
  assert.equal(Core.buildPayload(state, QUESTIONS, {}).answers.estilos, "");

  // opção exclusiva ("Ainda não sei") desmarca as outras e é desmarcada por elas
  const dias = screen("ritmo").fields.find((f) => f.id === "dias");
  assert.deepEqual(Core.toggleMulti(dias, ["sab", "dom"], "nao_sei"), ["nao_sei"]);
  assert.deepEqual(Core.toggleMulti(dias, ["nao_sei"], "sab"), ["sab"]);
  // valor que não existe não entra
  assert.deepEqual(Core.toggleMulti(field, [], "pvp"), []);
});

// ---------------------------------------------------------------- Estado da v1

test("estado da v1: começa limpo pela chave v2 e nada de hardware antigo aparece", () => {
  assert.notEqual(Core.STORAGE_KEY, "craft-ferias:progresso");
  const v1 = {
    v: 1,
    current: "hardware_pc",
    answers: { nick: "Steve", placa_video: "ANGLE (AMD, Radeon R9 200 Series", ram: "8", sistema: "windows" },
    prefilled: { placa_video: true, ram: true },
    detected: { gpu: "ANGLE (AMD, Radeon R9 200 Series", ramGb: 8 }
  };
  const storage = memoryStorage({ "craft-ferias:progresso": JSON.stringify(v1) });
  const state = Core.loadProgress(storage);
  assert.deepEqual(state, Core.createState());
  assert.equal(state.detected, undefined);
  assert.equal(state.prefilled, undefined);

  // mesmo que um estado v1 caia na chave nova, ele é descartado
  const same = memoryStorage({ [Core.STORAGE_KEY]: JSON.stringify(v1) });
  assert.deepEqual(Core.loadProgress(same), Core.createState());

  // e o payload não tem mais campo de detecção
  const payload = Core.buildPayload(filledState(), QUESTIONS, {});
  assert.deepEqual(Object.keys(payload).sort(), ["answers", "submittedAt", "userAgent", "version"]);
  assert.equal(payload.version, "questionario-v2");
});

// ---------------------------------------------------------------- Hardware em branco

test("hardware em branco: segue sem processador e placa, e a planilha recebe vazio", () => {
  const pc = screen("hardware_pc");
  const answers = { tipo_pc: "notebook", sistema: "nao_sei" };
  assert.equal(Core.validateScreen(pc, answers).valid, true);
  assert.equal(Core.validateScreen(pc, Object.assign({}, answers, { placa_video: "   " })).valid, true);

  const state = filledState();
  Object.assign(state.answers, answers);
  const payload = Core.buildPayload(state, QUESTIONS, {});
  assert.equal(payload.answers.processador, "");
  assert.equal(payload.answers.placa_video, "");
  assert.equal(payload.answers.tipo_pc, "Notebook");

  // as escolhas continuam obrigatórias
  const r = Core.validateScreen(pc, {});
  assert.equal(r.valid, false);
  assert.equal(r.firstInvalid, "tipo_pc");
  assert.ok(r.errors.sistema);
  assert.equal(r.errors.processador, undefined);
});

test("hardware: nenhum campo vem preenchido e cada texto tem exemplo e onde achar", () => {
  const hw = QUESTIONS.filter((q) => q.step === "hardware");
  assert.equal(hw.length, 2);
  assert.equal(screen("no_pc_do_jogo"), undefined);
  for (const s of hw) {
    for (const f of s.fields) {
      assert.equal(f.detect, undefined, f.id);
      if (f.type === "text") {
        assert.match(f.placeholder, /^Ex\.: /, f.id);
        assert.ok(f.where && f.where.windows && f.where.mac && f.where.linux, f.id);
      }
    }
  }
  assert.equal(Core.createState().answers.placa_video, undefined);
  // nada de detecção no código do site
  for (const file of fs.readdirSync(SITE).filter((f) => f.endsWith(".js"))) {
    const src = fs.readFileSync(path.join(SITE, file), "utf8");
    assert.doesNotMatch(src, /WEBGL|deviceMemory|hardwareConcurrency|parseHardware/, file);
  }
  assert.equal(fs.existsSync(path.join(SITE, "hardware.js")), false);
});

// ---------------------------------------------------------------- Envio (como na v1)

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
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.mode, "no-cors");
  assert.match(calls[0].init.headers["Content-Type"], /^text\/plain/);
  assert.deepEqual(JSON.parse(calls[0].init.body), payload);
  assert.equal(JSON.parse(storage.getItem(Core.LOCAL_COPY_KEY)).length, 1);
});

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

test("falha de rede: 'failed' e as respostas continuam no storage", async () => {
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
  assert.equal(JSON.parse(storage.getItem(Core.LOCAL_COPY_KEY))[0].answers.nick, "Steve");

  const again = await Core.submitAnswers(payload, {
    fetch: () => { throw new Error("boom"); },
    storage,
    config: { ENDPOINT_URL: "https://exemplo.invalid/exec" }
  });
  assert.equal(again, "failed");
});

test("JSON corrompido ou storage que lança erro: recomeça limpo; recarregar volta na mesma tela", () => {
  const storage = memoryStorage();
  const state = filledState();
  state.current = "estilo_gosto";
  assert.equal(Core.saveProgress(storage, state), true);
  const back = Core.loadProgress(storage);
  assert.equal(back.current, "estilo_gosto");
  assert.deepEqual(back.answers, state.answers);

  for (const bad of ["{nao é json", "null", "[]", '{"v":1,"answers":{}}', '{"v":2,"answers":"x"}']) {
    assert.deepEqual(Core.loadProgress(memoryStorage({ [Core.STORAGE_KEY]: bad })), Core.createState());
  }
  const throwing = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
  assert.deepEqual(Core.loadProgress(throwing), Core.createState());
  assert.equal(Core.saveProgress(throwing, state), false);
});

// ---------------------------------------------------------------- estrutura

test("payload: uma chave por pergunta, na ordem das telas, com campo condicional vazio", () => {
  const payload = Core.buildPayload(filledState(), QUESTIONS, { userAgent: "UA", now: () => new Date("2026-12-17T10:00:00Z") });
  assert.equal(payload.submittedAt, "2026-12-17T10:00:00.000Z");
  assert.equal(payload.userAgent, "UA");
  const keys = Object.keys(payload.answers);
  assert.deepEqual(keys.slice(0, 4), ["nick", "conta_original", "vai_jogar", "estilos"]);
  for (const k of ["tipo_modpack", "mod_interessante", "placa_video", "recado"]) assert.ok(keys.includes(k), k);
  assert.equal(payload.answers.dias, "Sábado, Domingo");
  assert.equal(payload.answers.ram, "16 GB");
  assert.equal(payload.answers.quais_modpacks, ""); // escondida porque "nunca"
  assert.equal(Core.filenameFor(payload), "craft-das-ferias-Steve-2026-12-17.json");

  const s = filledState();
  s.answers.jogou_modpack = "pouco";
  s.answers.quais_modpacks = "  um com dragão ";
  assert.equal(Core.buildPayload(s, QUESTIONS, {}).answers.quais_modpacks, "um com dragão");
  assert.equal(Core.visibleFields(screen("mods"), s.answers).length, 4);
  assert.equal(Core.visibleFields(screen("mods"), filledState().answers).length, 3);
});

test("etapas: toda tela liga a uma aba, na ordem Quem é, Estilo, Mods, Ritmo, Hardware, Enviar", () => {
  assert.deepEqual(STEPS.map((s) => s.label), ["Quem é", "Estilo", "Mods", "Ritmo", "Hardware", "Enviar"]);
  let last = 0;
  for (const q of QUESTIONS) {
    const i = Core.stepIndex(STEPS, q.step);
    assert.ok(i >= last, "ordem: " + q.id);
    last = i;
  }
  for (const s of STEPS) assert.ok(QUESTIONS.some((q) => q.step === s.id), s.id);
  for (const s of STEPS) assert.ok(Pixel.SPRITES[s.icon], "ícone " + s.icon);
});

test("estilos: 13 cards de múltipla escolha, cada um com ilustração e etiqueta, sem pares", () => {
  const field = screen("estilos");
  assert.equal(field.type, "multi");
  assert.equal(field.cards, true);
  assert.equal(field.required, true);
  assert.equal(field.options.length, 13);
  for (const o of field.options) {
    assert.ok(o.tag, o.value);
    assert.ok(Pixel.SPRITES[o.art] && Pixel.COVERS[o.art], "ilustração " + o.art);
  }
  for (const q of QUESTIONS) assert.notEqual(q.type, "scale", "par isso-ou-aquilo: " + q.id);
});

test("pixel art: sprites 16x16 com paleta completa", () => {
  for (const [id, sp] of Object.entries(Pixel.SPRITES)) {
    assert.equal(sp.rows.length, 16, id);
    for (const row of sp.rows) {
      assert.equal(row.length, 16, id + ": " + row);
      for (const ch of row) if (ch !== ".") assert.ok(sp.pal[ch], id + " sem cor para " + ch);
    }
  }
  assert.match(Pixel.spriteSvg("pc"), /^<svg[^>]*currentColor/);
});

test("HUD: nível é a etapa atual e as barras vão de 0 a 1", () => {
  const intro = Core.progressStats(QUESTIONS, STEPS, Core.createState());
  assert.equal(intro.level, 0);
  assert.equal(intro.overall, 0);
  assert.equal(intro.reachable, 0);

  const st = filledState();
  st.current = "estilo_gosto";
  const mid = Core.progressStats(QUESTIONS, STEPS, st);
  assert.equal(mid.level, 2);
  assert.equal(mid.stepId, "estilo");
  assert.equal(mid.step, 0.5);
  assert.ok(mid.overall > 0 && mid.overall < 1);
  assert.ok(mid.required > 0 && mid.required < 1);
  assert.equal(mid.reachable, 1); // falta a dificuldade, na etapa Estilo

  st.current = "review";
  const end = Core.progressStats(QUESTIONS, STEPS, st);
  assert.equal(end.level, STEPS.length);
  assert.equal(end.overall, 1);
});

test("perguntas sem jargão de modpack e com ids únicos", () => {
  const banned = /\b(loader|forge|fabric|neoforge|quilt|tech mods?|tps|jvm|heap)\b/i;
  const ids = new Set();
  for (const s of QUESTIONS) {
    assert.ok(["choice", "multi", "text", "group"].includes(s.type), s.id);
    assert.ok(!ids.has(s.id), "id único: " + s.id);
    ids.add(s.id);
    for (const f of Core.screenFields(s)) {
      if (f !== s) {
        assert.ok(!ids.has(f.id), "id único: " + f.id);
        ids.add(f.id);
      }
      const texts = [s.title, s.help, f.label, f.help, f.placeholder]
        .concat((f.options || []).flatMap((o) => [o.label, o.hint]));
      for (const t of texts) if (t) assert.doesNotMatch(t, banned, "jargão em " + f.id + ": " + t);
    }
  }
});
