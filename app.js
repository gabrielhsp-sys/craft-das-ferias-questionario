/*
 * Motor da jornada: uma tela por vez, a partir de questions.js.
 * Regras (validação, progresso, payload, envio) ficam em core.js.
 */
(function () {
  "use strict";

  var Core = window.CraftCore;
  var QUESTIONS = window.CRAFT_QUESTIONS || [];
  var CONFIG = window.CRAFT_CONFIG || {};
  var AUTO_ADVANCE_MS = 380;

  var mount = document.getElementById("journey");
  if (!Core || !mount) return;

  var storage = pickStorage();
  var state = Core.loadProgress(storage);
  var advanceTimer = null;
  var returnToReview = false;
  var sending = false;

  // ------------------------------------------------------------ utilidades

  // localStorage pode lançar erro (modo privado, file:// em alguns navegadores).
  function pickStorage() {
    try {
      var s = window.localStorage;
      var probe = "craft-ferias:teste";
      s.setItem(probe, "1");
      s.removeItem(probe);
      return s;
    } catch (e) {
      var mem = {};
      return {
        getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
        setItem: function (k, v) { mem[k] = String(v); },
        removeItem: function (k) { delete mem[k]; }
      };
    }
  }

  function save() { Core.saveProgress(storage, state); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k.indexOf("on") === 0) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? "" : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }

  function findScreen(id) {
    for (var i = 0; i < QUESTIONS.length; i++) if (QUESTIONS[i].id === id) return QUESTIONS[i];
    return null;
  }

  function visible() { return Core.visibleScreens(QUESTIONS, state.answers); }

  function setAnswer(id, value) {
    state.answers[id] = value;
    if (state.prefilled[id] === true) state.prefilled[id] = false; // a pessoa mexeu: deixa de ser chute
    if (id === "no_pc_do_jogo" && value !== "sim") clearPrefilled();
    save();
  }

  function clearPrefilled() {
    Object.keys(state.prefilled).forEach(function (k) {
      if (state.prefilled[k] === true) delete state.answers[k];
      delete state.prefilled[k];
    });
  }

  // ------------------------------------------------------------ navegação

  function go(id) {
    clearTimeout(advanceTimer);
    state.current = id;
    save();
    render();
  }

  function next() {
    clearTimeout(advanceTimer);
    var screen = findScreen(state.current);
    if (!screen) return go("review");
    var check = Core.validateScreen(screen, state.answers);
    if (!check.valid) return showErrors(check.errors, check.firstInvalid);
    if (returnToReview) {
      returnToReview = false;
      return go("review");
    }
    var list = visible();
    var idx = list.indexOf(screen);
    var after = list[idx + 1];
    go(after ? after.id : "review");
  }

  function back() {
    clearTimeout(advanceTimer);
    if (returnToReview) {
      returnToReview = false;
      return go("review");
    }
    if (state.current === "review") {
      var all = visible();
      return go(all.length ? all[all.length - 1].id : "intro");
    }
    var list = visible();
    var idx = list.indexOf(findScreen(state.current));
    go(idx > 0 ? list[idx - 1].id : "intro");
  }

  function firstPending() {
    var list = visible();
    for (var i = 0; i < list.length; i++) {
      if (!Core.validateScreen(list[i], state.answers).valid) return list[i].id;
    }
    return "review";
  }

  function scheduleAdvance(screenId) {
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(function () {
      if (state.current === screenId) next();
    }, AUTO_ADVANCE_MS);
  }

  // ------------------------------------------------------------ erros

  function showErrors(errors, firstId) {
    Object.keys(errors).forEach(function (id) {
      var box = mount.querySelector('[data-field="' + id + '"]');
      if (!box) return;
      var msg = box.querySelector(".q-error");
      if (msg) msg.textContent = errors[id];
      box.classList.remove("is-invalid");
      void box.offsetWidth; // reinicia a animação de tremida
      box.classList.add("is-invalid");
      var input = box.querySelector("input, textarea");
      if (input) input.setAttribute("aria-invalid", "true");
    });
    var first = mount.querySelector('[data-field="' + firstId + '"]');
    if (first) {
      var target = first.querySelector("input, textarea, button");
      if (target) target.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function clearError(id) {
    var box = mount.querySelector('[data-field="' + id + '"]');
    if (!box) return;
    box.classList.remove("is-invalid");
    var msg = box.querySelector(".q-error");
    if (msg) msg.textContent = "";
    var input = box.querySelector("input, textarea");
    if (input) input.removeAttribute("aria-invalid");
  }

  // ------------------------------------------------------------ hardware

  function ensureDetected() {
    if (!state.detected) {
      state.detected = Core.parseHardware({ navigator: window.navigator, document: document });
      save();
    }
    return state.detected;
  }

  // Chute do navegador entra só em campo vazio e só uma vez por campo.
  function applyHardwareGuesses(screen) {
    var det = ensureDetected();
    if (state.answers.no_pc_do_jogo !== "sim" || det.isMobile === true) return;
    screen.fields.forEach(function (f) {
      if (!f.detect || f.detect === "cpu") return;
      if (Object.prototype.hasOwnProperty.call(state.prefilled, f.id)) return;
      var guess = det[f.detect];
      if (guess && Core.isEmpty(state.answers[f.id])) {
        state.answers[f.id] = guess;
        state.prefilled[f.id] = true;
      } else {
        state.prefilled[f.id] = false;
      }
    });
    save();
  }

  function detectNote(field) {
    var det = state.detected || {};
    var onPc = state.answers.no_pc_do_jogo === "sim" && det.isMobile !== true;
    if (!onPc || !field.detect) return null;
    if (field.detect === "cpu") {
      return det.cpuThreads
        ? el("p", { class: "detect-note is-hint", text: "O navegador viu " + det.cpuThreads + " núcleos de processamento. Ajuda, mas o nome do processador é com você." })
        : null;
    }
    if (state.prefilled[field.id] === true) {
      var extra = field.detect === "ram" && det.ramGb === 8
        ? " O navegador só sabe dizer \"8 GB ou mais\": se tiver mais, corrija."
        : "";
      return el("p", { class: "detect-note" }, [el("span", { class: "detect-tag", text: "detectamos isto" }), " Confira." + extra]);
    }
    if (field.detect === "gpu" && !det.gpu && Core.isEmpty(state.answers[field.id])) {
      return el("p", { class: "detect-note is-hint", text: "O navegador escondeu a placa de vídeo. Veja abaixo onde achar o nome." });
    }
    return null;
  }

  function refreshDetectNote(field, box) {
    var old = box.querySelector(".detect-note");
    var fresh = detectNote(field);
    if (old && fresh) old.replaceWith(fresh);
    else if (old) old.remove();
    else if (fresh) box.insertBefore(fresh, box.querySelector(".field-help, .q-error"));
  }

  // ------------------------------------------------------------ campos

  function optionButton(field, opt, selected, onPick, extraClass) {
    var btn = el("button", {
      type: "button",
      class: "opt" + (extraClass ? " " + extraClass : ""),
      "aria-pressed": selected ? "true" : "false",
      "data-value": opt.value,
      onclick: function () { onPick(opt, btn); }
    }, [
      el("span", { class: "opt-mark", "aria-hidden": "true" }),
      el("span", { class: "opt-text" }, [
        el("span", { class: "opt-label", text: opt.label }),
        opt.hint ? el("span", { class: "opt-hint", text: opt.hint }) : null
      ])
    ]);
    return btn;
  }

  function markSingle(group, value) {
    Array.prototype.forEach.call(group.querySelectorAll(".opt"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-value") === value ? "true" : "false");
    });
  }

  function renderChoice(field, opts) {
    var group = el("div", { class: "opts" + (opts.compact ? " is-compact" : ""), role: "group", "aria-labelledby": opts.labelId });
    field.options.forEach(function (opt) {
      group.appendChild(optionButton(field, opt, state.answers[field.id] === opt.value, function (o) {
        setAnswer(field.id, o.value);
        markSingle(group, o.value);
        clearError(field.id);
        if (opts.onChange) opts.onChange();
        if (opts.autoAdvance) scheduleAdvance(state.current);
      }));
    });
    return group;
  }

  function renderScale(field, labelId) {
    var left = field.options[0], middle = field.options[1], right = field.options[2];
    var group = el("div", { class: "scale", role: "group", "aria-labelledby": labelId });
    function pick(o) {
      setAnswer(field.id, o.value);
      markSingle(group, o.value);
      clearError(field.id);
      scheduleAdvance(state.current);
    }
    var cur = state.answers[field.id];
    group.appendChild(el("div", { class: "scale-sides" }, [
      optionButton(field, left, cur === left.value, pick, "side side-left"),
      el("span", { class: "scale-vs", "aria-hidden": "true", text: "ou" }),
      optionButton(field, right, cur === right.value, pick, "side side-right")
    ]));
    group.appendChild(optionButton(field, middle, cur === middle.value, pick, "middle"));
    return group;
  }

  function renderMulti(field, labelId) {
    var group = el("div", { class: "opts is-grid", role: "group", "aria-labelledby": labelId });
    field.options.forEach(function (opt) {
      var cur = state.answers[field.id] || [];
      group.appendChild(optionButton(field, opt, cur.indexOf(opt.value) !== -1, function (o) {
        var list = (state.answers[field.id] || []).slice();
        var i = list.indexOf(o.value);
        if (i !== -1) list.splice(i, 1);
        else if (o.exclusive) list = [o.value];
        else {
          list = list.filter(function (v) {
            return !field.options.some(function (x) { return x.exclusive && x.value === v; });
          });
          list.push(o.value);
        }
        setAnswer(field.id, list);
        Array.prototype.forEach.call(group.querySelectorAll(".opt"), function (b) {
          b.setAttribute("aria-pressed", list.indexOf(b.getAttribute("data-value")) !== -1 ? "true" : "false");
        });
        clearError(field.id);
      }, "is-check"));
    });
    return group;
  }

  function renderText(field, labelId, onChange) {
    var attrs = {
      class: "q-input",
      id: "in-" + field.id,
      "aria-labelledby": labelId,
      maxlength: field.maxLength || 600,
      placeholder: field.placeholder || "",
      autocomplete: "off",
      spellcheck: field.id === "nick" ? "false" : "true",
      oninput: function (e) {
        setAnswer(field.id, e.target.value);
        clearError(field.id);
        if (onChange) onChange();
      }
    };
    var input;
    if (field.multiline) {
      attrs.rows = 4;
      input = el("textarea", attrs);
    } else {
      attrs.type = "text";
      attrs.enterkeyhint = "next";
      attrs.onkeydown = function (e) {
        if (e.key === "Enter") { e.preventDefault(); next(); }
      };
      input = el("input", attrs);
    }
    input.value = state.answers[field.id] || "";
    return input;
  }

  // ------------------------------------------------------------ telas

  function hud(showProgress) {
    var list = visible();
    var idx = list.indexOf(findScreen(state.current));
    var total = list.length;
    var done = state.current === "review" ? total : Math.max(0, idx);
    var bar = el("div", {
      class: "xp",
      role: "progressbar",
      "aria-label": "Progresso",
      "aria-valuemin": "0",
      "aria-valuemax": String(total),
      "aria-valuenow": String(done)
    });
    for (var i = 0; i < total; i++) {
      bar.appendChild(el("span", { class: "xp-cell" + (i < done ? " is-full" : i === done ? " is-now" : "") }));
    }
    return el("div", { class: "hud" }, [
      el("button", { type: "button", class: "btn-back", onclick: back }, [el("span", { "aria-hidden": "true", text: "◀ " }), "voltar"]),
      showProgress ? bar : null,
      showProgress ? el("span", { class: "xp-count", text: state.current === "review" ? "revisão" : (idx + 1) + "/" + total }) : null
    ]);
  }

  function renderQuestion(screen) {
    if (screen.type === "hardware") applyHardwareGuesses(screen);

    var titleId = "t-" + screen.id;
    var card = el("section", { class: "card" }, [
      el("p", { class: "block-label", text: screen.block }),
      el("h1", { class: "q-title", id: titleId, tabindex: "-1", text: screen.title }),
      screen.help ? el("p", { class: "q-help", text: screen.help }) : null
    ]);

    var autoFocus = null;

    if (screen.type === "hardware") {
      screen.fields.forEach(function (f) {
        var labelId = "l-" + f.id;
        var box = el("div", { class: "field", "data-field": f.id });
        box.appendChild(el("p", { class: "field-label", id: labelId }, [
          f.label,
          f.required ? null : el("span", { class: "optional", text: " (se souber)" })
        ]));
        var onChange = function () { refreshDetectNote(f, box); };
        box.appendChild(f.type === "text"
          ? renderText(f, labelId, onChange)
          : renderChoice(f, { labelId: labelId, compact: true, onChange: onChange }));
        var note = detectNote(f);
        if (note) box.appendChild(note);
        if (f.help) box.appendChild(el("p", { class: "field-help", text: f.help }));
        box.appendChild(el("p", { class: "q-error", role: "alert" }));
        card.appendChild(box);
      });
    } else {
      var box = el("div", { class: "field", "data-field": screen.id });
      if (screen.type === "choice") box.appendChild(renderChoice(screen, { labelId: titleId, autoAdvance: true }));
      else if (screen.type === "scale") box.appendChild(renderScale(screen, titleId));
      else if (screen.type === "multi") box.appendChild(renderMulti(screen, titleId));
      else {
        autoFocus = renderText(screen, titleId);
        box.appendChild(autoFocus);
        if (!screen.required) box.appendChild(el("p", { class: "field-help", text: "Pode deixar em branco." }));
      }
      box.appendChild(el("p", { class: "q-error", role: "alert" }));
      card.appendChild(box);
    }

    var isLast = visible().slice(-1)[0] === screen;
    var label = returnToReview ? "salvar e voltar" : isLast ? "revisar" : "avançar";
    var actions = el("div", { class: "actions" }, [
      el("button", { type: "button", class: "btn-block btn-green", onclick: next }, [label, el("span", { class: "btn-arrow", "aria-hidden": "true", text: "▶" })])
    ]);

    return { nodes: [hud(true), card, actions], focus: autoFocus || card.querySelector(".q-title") };
  }

  function renderIntro() {
    var started = Object.keys(state.answers).length > 0;
    var resetArmed = false;
    var resetBtn = el("button", {
      type: "button",
      class: "btn-link",
      onclick: function () {
        if (!resetArmed) {
          resetArmed = true;
          resetBtn.textContent = "tem certeza? toque de novo para apagar tudo";
          return;
        }
        state = Core.createState();
        returnToReview = false;
        save();
        render();
      }
    }, ["começar do zero"]);

    var title = el("h1", { class: "logo-title", tabindex: "-1" }, [
      el("span", { class: "logo-line", text: "Craft" }),
      el("span", { class: "logo-line is-small", text: "das Férias" })
    ]);

    var nodes = [
      el("section", { class: "intro" }, [
        el("p", { class: "kicker", text: "convite · servidor com mods" }),
        title,
        el("p", { class: "lead", text: "O Gabriel vai abrir um servidor de Minecraft com mods para a turma jogar junto nas férias." }),
        el("p", { class: "lead is-dim", text: "Responda umas perguntas rápidas. Suas respostas escolhem o que vai ter no jogo e garantem que ele rode liso no seu computador." }),
        el("ul", { class: "facts" }, [
          el("li", { text: "uns 5 minutos" }),
          el("li", { text: "uma pergunta por tela" }),
          el("li", { text: "dá para voltar e mudar" })
        ]),
        el("div", { class: "actions is-intro" }, [
          el("button", {
            type: "button",
            class: "btn-block btn-green is-big",
            onclick: function () { go(started ? firstPending() : visible()[0].id); }
          }, [started ? "continuar" : "bora começar", el("span", { class: "btn-arrow", "aria-hidden": "true", text: "▶" })]),
          started ? resetBtn : null
        ])
      ])
    ];
    return { nodes: nodes, focus: title };
  }

  function renderReview() {
    var list = visible();
    var rows = el("dl", { class: "review" });
    list.forEach(function (screen) {
      Core.screenFields(screen).forEach(function (f) {
        var value = Core.labelFor(f, state.answers[f.id]);
        rows.appendChild(el("div", { class: "review-row" }, [
          el("dt", { text: f.short || f.title || f.label }),
          el("dd", { class: value ? "" : "is-empty", text: value || "sem resposta" }),
          el("button", {
            type: "button",
            class: "btn-edit",
            "aria-label": "Editar: " + (f.short || f.title || f.label),
            onclick: function () { returnToReview = true; go(screen.id); }
          }, ["editar"])
        ]));
      });
    });

    var status = el("p", { class: "send-status", role: "status", "aria-live": "polite" });
    var sendBtn = el("button", { type: "button", class: "btn-block btn-green is-big", onclick: function () { send(sendBtn, status); } },
      ["enviar respostas", el("span", { class: "btn-arrow", "aria-hidden": "true", text: "▶" })]);

    var title = el("h1", { class: "q-title", tabindex: "-1", text: "Confere aí" });
    var card = el("section", { class: "card" }, [
      el("p", { class: "block-label", text: "Revisão" }),
      title,
      el("p", { class: "q-help", text: "Está tudo certo? Toque em \"editar\" para mudar qualquer resposta antes de enviar." }),
      rows
    ]);
    return { nodes: [hud(true), card, el("div", { class: "actions" }, [sendBtn, status])], focus: title };
  }

  function send(btn, status) {
    if (sending) return;
    var pending = visible().filter(function (s) { return !Core.validateScreen(s, state.answers).valid; })[0];
    if (pending) {
      status.textContent = "Falta responder uma pergunta. Levando você até ela...";
      setTimeout(function () { go(pending.id); setTimeout(next, 50); }, 700);
      return;
    }
    sending = true;
    if (btn) {
      btn.disabled = true;
      btn.firstChild.textContent = "enviando...";
    }
    var payload = Core.buildPayload(state, QUESTIONS, { userAgent: navigator.userAgent || "" });
    Core.submitAnswers(payload, {
      fetch: typeof window.fetch === "function" ? window.fetch.bind(window) : null,
      config: CONFIG,
      storage: storage
    }).then(function (result) {
      sending = false;
      state.result = result;
      state.lastPayload = payload;
      go("done");
    });
  }

  function download() {
    var payload = state.lastPayload || Core.buildPayload(state, QUESTIONS, { userAgent: navigator.userAgent || "" });
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = el("a", { href: url, download: Core.filenameFor(payload) });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function renderDone() {
    var nick = String(state.answers.nick || "").trim();
    var result = state.result || "saved-local";
    var downloadBtn = function (primary) {
      return el("button", { type: "button", class: "btn-block " + (primary ? "btn-green is-big" : "btn-stone"), onclick: download },
        ["baixar minhas respostas (.json)"]);
    };
    var editBtn = el("button", {
      type: "button",
      class: "btn-link",
      onclick: function () { go("review"); }
    }, ["mudar alguma resposta e enviar de novo"]);

    var title, texts, buttons;
    if (result === "sent") {
      title = "Resposta enviada!";
      texts = [
        "Valeu" + (nick ? ", " + nick : "") + "! O Gabriel vai juntar as respostas da turma e montar o modpack.",
        "Se mudar de ideia, é só enviar de novo: vale a última resposta."
      ];
      buttons = [downloadBtn(false), editBtn];
    } else if (result === "failed") {
      title = "Não deu para enviar";
      texts = [
        "Parece que a internet falhou no caminho. Calma: suas respostas estão guardadas neste navegador.",
        "Tente de novo daqui a pouco. Se continuar sem ir, baixe o arquivo e mande para o Gabriel."
      ];
      var status = el("p", { class: "send-status", role: "status", "aria-live": "polite" });
      var retry = el("button", { type: "button", class: "btn-block btn-green is-big", onclick: function () { send(retry, status); } },
        ["tentar de novo", el("span", { class: "btn-arrow", "aria-hidden": "true", text: "▶" })]);
      buttons = [retry, status, downloadBtn(false), editBtn];
    } else {
      title = "Salvo aqui";
      texts = [
        "Sua resposta ficou salva neste navegador" + (nick ? ", " + nick : "") + ".",
        "Baixe o arquivo abaixo e mande para o Gabriel no grupo."
      ];
      buttons = [downloadBtn(true), editBtn];
    }

    var h = el("h1", { class: "done-title", tabindex: "-1", text: title });
    var nodes = [
      el("section", { class: "done is-" + result }, [
        el("div", { class: "done-icon", "aria-hidden": "true" }),
        h
      ].concat(texts.map(function (t) { return el("p", { class: "lead", text: t }); }))
        .concat([el("div", { class: "actions is-done" }, buttons)]))
    ];
    return { nodes: nodes, focus: h };
  }

  // ------------------------------------------------------------ render

  function render() {
    var id = state.current;
    var view;
    if (id === "intro") view = renderIntro();
    else if (id === "review") view = renderReview();
    else if (id === "done") view = renderDone();
    else {
      var screen = findScreen(id);
      if (!screen || !Core.isVisible(screen, state.answers)) {
        state.current = "intro";
        save();
        view = renderIntro();
      } else {
        view = renderQuestion(screen);
      }
    }

    var stage = el("div", { class: "stage is-entering", "data-screen": state.current }, view.nodes);
    mount.replaceChildren(stage);
    window.scrollTo(0, 0);
    if (view.focus) {
      try { view.focus.focus({ preventScroll: true }); } catch (e) { /* sem foco, sem problema */ }
    }
  }

  render();
})();
