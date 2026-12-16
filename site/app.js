/*
 * Motor da jornada: uma tela por vez, a partir de questions.js, no visual de
 * refs/html/code(2).html (cena em pixel art, painel com ameias, HUD, barra de
 * abas creme, cards ilustrados, painel ciano, faixa dourada).
 * Regras (validação, progresso, payload, envio) ficam em core.js; desenhos em
 * pixelart.js.
 */
(function () {
  "use strict";

  var Core = window.CraftCore;
  var Pixel = window.CraftPixel;
  var QUESTIONS = window.CRAFT_QUESTIONS || [];
  var STEPS = window.CRAFT_STEPS || [];
  var CONFIG = window.CRAFT_CONFIG || {};
  var AUTO_ADVANCE_MS = 380;
  var FRAME_MS = 120;
  var REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  var mount = document.getElementById("journey");
  var headerStatus = document.getElementById("headerStatus");
  if (!Core || !Pixel || !mount) return;

  var storage = pickStorage();
  var state = Core.loadProgress(storage);
  var advanceTimer = null;
  var returnToReview = false;
  var sending = false;
  var heroScene = "vila";

  // ------------------------------------------------------------ utilidades

  // localStorage pode lançar erro (modo privado, file:// em alguns navegadores).
  function pickStorage() {
    try {
      var s = window.localStorage;
      var probe = "craft-das-ferias:teste";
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

  function canvas(w, h, cls) {
    return el("canvas", { class: "pixel-art" + (cls ? " " + cls : ""), width: String(w), height: String(h), "aria-hidden": "true" });
  }

  // Ícone em SVG gerado por pixelart.js (texto nosso, não vem de fora).
  function icon(id, cls) {
    var span = el("span", { class: "px-icon" + (cls ? " " + cls : ""), "aria-hidden": "true" });
    span.innerHTML = Pixel.spriteSvg(id);
    return span;
  }

  function arrow(text) { return el("span", { class: "btn-arrow", "aria-hidden": "true", text: text || ">" }); }

  function findScreen(id) {
    for (var i = 0; i < QUESTIONS.length; i++) if (QUESTIONS[i].id === id) return QUESTIONS[i];
    return null;
  }

  function findField(id) {
    for (var i = 0; i < QUESTIONS.length; i++) {
      var fields = Core.screenFields(QUESTIONS[i]);
      for (var j = 0; j < fields.length; j++) if (fields[j].id === id) return fields[j];
    }
    return null;
  }

  function visible() { return Core.visibleScreens(QUESTIONS, state.answers); }

  function stats() { return Core.progressStats(QUESTIONS, STEPS, state); }

  function stepMeta(id) {
    var i = Core.stepIndex(STEPS, id);
    return i === -1 ? null : STEPS[i];
  }

  function setAnswer(id, value) {
    state.answers[id] = value;
    save();
    updateHud();
    updateTabs();
  }

  // ------------------------------------------------------------ animação

  var animated = [];
  var frame = 0;

  function animate(node, draw) {
    draw(frame);
    if (!REDUCED) animated.push({ node: node, draw: draw });
  }

  if (!REDUCED) {
    setInterval(function () {
      if (document.hidden || !animated.length) return;
      frame++;
      animated = animated.filter(function (a) { return a.node.isConnected; });
      animated.forEach(function (a) { a.draw(frame); });
    }, FRAME_MS);
  }

  function goldParticles(count) {
    var layer = el("div", { class: "gold-particles-layer", "aria-hidden": "true" });
    for (var i = 0; i < count; i++) {
      var p = el("span", { class: "gold-particle" });
      p.style.left = (Math.random() * 100).toFixed(1) + "%";
      p.style.bottom = (Math.random() * 45).toFixed(1) + "%";
      p.style.animationDuration = (3.5 + Math.random() * 4.5).toFixed(2) + "s";
      p.style.animationDelay = (Math.random() * 4).toFixed(2) + "s";
      layer.appendChild(p);
    }
    return layer;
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
    var after = list[list.indexOf(screen) + 1];
    go(after ? after.id : "review");
  }

  function back() {
    clearTimeout(advanceTimer);
    if (returnToReview) {
      returnToReview = false;
      return go("review");
    }
    var list = visible();
    if (state.current === "review") return go(list.length ? list[list.length - 1].id : "intro");
    var idx = list.indexOf(findScreen(state.current));
    go(idx > 0 ? list[idx - 1].id : "intro");
  }

  function firstPending() {
    var s = Core.firstPendingScreen(QUESTIONS, state.answers);
    return s ? s.id : "review";
  }

  function goStep(i) {
    var step = STEPS[i];
    if (!step) return;
    returnToReview = false;
    var first = visible().filter(function (s) { return s.step === step.id; })[0];
    go(first ? first.id : "review");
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
    var note = mount.querySelector(".actions-note");
    if (note) note.textContent = errors[firstId] || "";
    var first = mount.querySelector('[data-field="' + firstId + '"]');
    if (first) {
      var target = first.querySelector("input, textarea, button");
      if (target) target.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center", behavior: REDUCED ? "auto" : "smooth" });
    }
  }

  function clearError(id) {
    var box = mount.querySelector('[data-field="' + id + '"]');
    if (box) {
      box.classList.remove("is-invalid");
      var msg = box.querySelector(".q-error");
      if (msg) msg.textContent = "";
      var input = box.querySelector("input, textarea");
      if (input) input.removeAttribute("aria-invalid");
    }
    var note = mount.querySelector(".actions-note");
    if (note) note.textContent = "";
  }

  // ------------------------------------------------------------ campos

  function optionButton(opt, selected, onPick, extraClass) {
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

  function markPressed(group, values) {
    Array.prototype.forEach.call(group.querySelectorAll("[data-value]"), function (b) {
      b.setAttribute("aria-pressed", values.indexOf(b.getAttribute("data-value")) !== -1 ? "true" : "false");
    });
  }

  function renderChoice(field, labelId, onChange) {
    var group = el("div", { class: "opts" + (field.options.length > 4 ? " is-wide" : ""), role: "group", "aria-labelledby": labelId });
    field.options.forEach(function (opt) {
      group.appendChild(optionButton(opt, state.answers[field.id] === opt.value, function (o) {
        setAnswer(field.id, o.value);
        markPressed(group, [o.value]);
        clearError(field.id);
        if (onChange) onChange();
      }));
    });
    return group;
  }

  function renderMulti(field, labelId, onChange) {
    var group = el("div", { class: "opts is-chips", role: "group", "aria-labelledby": labelId });
    field.options.forEach(function (opt) {
      var cur = state.answers[field.id] || [];
      group.appendChild(optionButton(opt, cur.indexOf(opt.value) !== -1, function (o) {
        var list = Core.toggleMulti(field, state.answers[field.id], o.value);
        setAnswer(field.id, list);
        markPressed(group, list);
        clearError(field.id);
        if (onChange) onChange();
      }, "is-check"));
    });
    return group;
  }

  // Grade de cards ilustrados (como "Descubra nossos jogos" da ref).
  function renderCards(field, labelId, onChange) {
    var grid = el("div", { class: "games-grid style-grid", role: "group", "aria-labelledby": labelId });
    field.options.forEach(function (opt) {
      var cur = state.answers[field.id] || [];
      var cover = canvas(32, 32, "game-canvas");
      Pixel.drawCover(cover, opt.art);
      var card = el("button", {
        type: "button",
        class: "game-card ornate-frame style-card",
        "aria-pressed": cur.indexOf(opt.value) !== -1 ? "true" : "false",
        "data-value": opt.value,
        onclick: function () {
          var list = Core.toggleMulti(field, state.answers[field.id], opt.value);
          setAnswer(field.id, list);
          markPressed(grid, list);
          clearError(field.id);
          if (onChange) onChange();
        }
      }, [
        el("span", { class: "game-cover-wrap" }, [
          el("span", { class: "game-cover-badge", text: opt.tag || opt.label }),
          el("span", { class: "style-check", "aria-hidden": "true" }),
          cover
        ]),
        el("span", { class: "game-card-body" }, [
          el("span", { class: "game-title", text: opt.label }),
          opt.hint ? el("span", { class: "game-meta", text: opt.hint }) : null
        ])
      ]);
      grid.appendChild(card);
    });
    return grid;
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
      attrs.rows = 3;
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

  var OS_ROWS = [
    { key: "windows", label: "Windows", answer: "windows" },
    { key: "mac", label: "Mac", answer: "macos" },
    { key: "linux", label: "Linux", answer: "linux" }
  ];

  // "Onde achar" para cada sistema; o sistema marcado na tela vem primeiro.
  function whereBox(field) {
    var mine = state.answers.sistema;
    var rows = OS_ROWS.slice().sort(function (a, b) {
      return (b.answer === mine ? 1 : 0) - (a.answer === mine ? 1 : 0);
    });
    return el("div", { class: "item-inspector where-box" }, [
      el("p", { class: "where-title", text: "Onde achar" }),
      el("dl", { class: "where-list" }, rows.map(function (r) {
        return el("div", { class: "where-row" + (r.answer === mine ? " is-mine" : "") }, [
          el("dt", { text: r.label }),
          el("dd", { text: field.where[r.key] })
        ]);
      }))
    ]);
  }

  function renderField(field, screen, onChange) {
    var single = field === screen;
    var labelId = single ? "t-" + screen.id : "l-" + field.id;
    var box = el("div", { class: "field field-" + field.type, "data-field": field.id });
    if (!single) {
      box.appendChild(el("p", { class: "field-label", id: labelId }, [
        field.label,
        field.required ? null : el("span", { class: "optional", text: " (opcional)" })
      ]));
      if (field.help) box.appendChild(el("p", { class: "field-help", text: field.help }));
    }
    box.appendChild(el("p", { class: "q-error", role: "alert" }));
    var control;
    if (field.type === "multi" && field.cards) control = renderCards(field, labelId, onChange);
    else if (field.type === "multi") control = renderMulti(field, labelId, onChange);
    else if (field.type === "choice") control = renderChoice(field, labelId, onChange);
    else control = renderText(field, labelId, onChange);
    box.appendChild(control);
    if (single && field.type === "text" && !field.required) box.appendChild(el("p", { class: "field-help", text: "Pode deixar em branco." }));
    if (field.where) box.appendChild(whereBox(field));
    if (!Core.isVisible(field, state.answers)) box.hidden = true;
    return box;
  }

  // ------------------------------------------------------------ HUD

  function statRow(label, value, ratio, cls, title) {
    var pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    var fill = el("div", { class: "stat-fill " + cls });
    fill.style.width = pct + "%";
    return el("div", { class: "stat-row" }, [
      el("span", { class: "stat-label", text: label }),
      el("div", {
        class: "stat-bar",
        role: "progressbar",
        "aria-label": title,
        "aria-valuemin": "0",
        "aria-valuemax": "100",
        "aria-valuenow": String(pct)
      }, [fill]),
      el("span", { class: "stat-value", text: value })
    ]);
  }

  // Painel do personagem: avatar, nick, nível = etapa, e três barras.
  function renderHud(compact) {
    var s = stats();
    var nick = String(state.answers.nick || "").trim();
    var portrait = canvas(16, 16);
    Pixel.drawAvatar(portrait, nick);
    var picked = (state.answers.estilos || []).slice(0, 3);
    var buffs = el("div", { class: "hud-buffs", "aria-hidden": "true" });
    for (var i = 0; i < 3; i++) {
      var slot = el("span", { class: "hud-buff-slot" + (picked[i] ? " is-on" : "") });
      if (picked[i]) {
        var c = canvas(16, 16);
        var opt = (findScreen("estilos").options || []).filter(function (o) { return o.value === picked[i]; })[0];
        Pixel.drawIcon(c, opt ? opt.art : picked[i]);
        slot.appendChild(c);
      }
      buffs.appendChild(slot);
    }
    var step = s.stepId ? stepMeta(s.stepId) : null;
    var stepScreens = visible().filter(function (q) { return step && q.step === step.id; }).length;
    return el("div", {
      class: "rpg-hud-widget ornate-frame hud" + (compact ? " is-compact" : ""),
      "data-hud": compact ? "compact" : "full",
      role: "group",
      "aria-label": "Seu personagem e o progresso"
    }, [
      el("div", { class: "hud-portrait" }, [portrait]),
      el("div", { class: "hud-bars" }, [
        el("div", { class: "hud-top" }, [
          el("span", { class: "hud-name", text: nick || "Seu personagem" }),
          buffs
        ]),
        statRow("progresso", s.passed + "/" + s.total, s.overall, "stat-hp", "Progresso geral"),
        statRow("obrigatórias", s.requiredDone + "/" + s.requiredTotal, s.required, "stat-mp", "Respostas obrigatórias feitas"),
        statRow("etapa", step ? Math.round(s.step * stepScreens) + "/" + stepScreens : "-", s.step, "stat-st", "Etapa atual"),
        el("div", { class: "hud-meta" }, [
          el("span", { text: "LVL " + s.level + " • " + (step ? step.label.toUpperCase() : "NOVATO") }),
          el("span", { text: s.level + "/" + STEPS.length })
        ])
      ])
    ]);
  }

  function updateHud() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-hud]"), function (node) {
      node.replaceWith(renderHud(node.getAttribute("data-hud") === "compact"));
    });
  }

  // ------------------------------------------------------------ moldura

  // Resposta nova pode liberar abas: refaz a barra no lugar.
  function updateTabs() {
    Array.prototype.forEach.call(document.querySelectorAll(".steps-bar"), function (node) {
      node.replaceWith(renderTabs());
    });
  }

  // Barra creme de abas: uma por etapa, com ícone.
  function renderTabs() {
    var s = stats();
    var cur = s.level - 1;
    var started = Object.keys(state.answers).length > 0;
    return el("nav", { class: "cream-category-bar steps-bar", "aria-label": "Etapas do questionário" }, STEPS.map(function (step, i) {
      var reachable = started ? i <= s.reachable : i === 0;
      var done = cur > i;
      return el("button", {
        type: "button",
        class: "cat-icon-btn" + (i === cur ? " active" : "") + (done ? " is-done" : ""),
        "aria-current": i === cur ? "step" : null,
        disabled: !reachable && i !== cur,
        title: i === cur ? "Você está aqui" : reachable ? "Ir para: " + step.label : "Responda as etapas anteriores primeiro",
        onclick: function () { if (i !== cur) goStep(i); }
      }, [
        icon(step.icon),
        el("span", { class: "cat-label", text: step.label }),
        done ? el("span", { class: "cat-done", "aria-hidden": "true", text: "✓" }) : null
      ]);
    }));
  }

  function renderStepTop(title) {
    return el("section", { class: "hero-wrapper is-step" }, [
      el("div", { class: "container" }, [
        el("p", { class: "hero-kicker", text: "Craft das Férias • questionário" }),
        el("h1", { class: "hero-super-title is-step", text: title, tabindex: "-1" }),
        renderTabs()
      ])
    ]);
  }

  function divider() {
    return el("div", { class: "ornate-divider", "aria-hidden": "true" }, [
      el("span", { class: "line" }), el("span", { class: "diamond" }), el("span", { class: "line" })
    ]);
  }

  function teeth() {
    var t = el("div", { class: "pixel-teeth", "aria-hidden": "true" });
    for (var i = 0; i < 12; i++) t.appendChild(el("span"));
    return t;
  }

  function footer() {
    return el("footer", { class: "site-footer" }, [
      el("div", { class: "container footer-bottom" }, [
        el("span", { text: "Craft das Férias • servidor de Minecraft com mods da turma" }),
        el("span", { text: "Suas respostas ficam salvas neste navegador até você enviar." })
      ])
    ]);
  }

  function setHeaderStatus(text) {
    if (!headerStatus) return;
    var nodes = [el("span", { class: "rpg-wallet", text: text })];
    if (state.current !== "intro") {
      nodes.push(el("button", {
        type: "button",
        class: "btn-pill-outline is-small",
        onclick: function () { returnToReview = false; go("intro"); }
      }, ["início"]));
    }
    headerStatus.replaceChildren.apply(headerStatus, nodes);
  }

  // ------------------------------------------------------------ telas

  function actionsRow(screen) {
    var isLast = visible().slice(-1)[0] === screen;
    var label = returnToReview ? "salvar e voltar" : isLast ? "revisar" : "avançar";
    return el("div", { class: "q-actions" }, [
      el("button", { type: "button", class: "btn-pill-outline", onclick: back }, [el("span", { "aria-hidden": "true", text: "◀ " }), "voltar"]),
      el("button", { type: "button", class: "btn-mc-green", onclick: next }, [el("span", { text: label }), arrow()]),
      el("p", { class: "actions-note", role: "alert" })
    ]);
  }

  function tipFor(stepId) {
    return {
      quem: "Seu nick aparece aqui no painel. Ele é o nome do seu personagem no servidor.",
      estilo: "Os três primeiros estilos que você marcar viram os ícones do seu painel.",
      mods: "Não sabe nome de mod? Tudo bem. Descreva do seu jeito ou deixe em branco.",
      ritmo: "Com os horários de todo mundo, o Gabriel marca as sessões em grupo.",
      hardware: "Nada aqui é lido do seu computador: você escreve. Não sabe? Deixe em branco e siga.",
      enviar: "Antes de enviar você revisa tudo e pode mudar qualquer resposta."
    }[stepId] || "";
  }

  function questionPanel(kind, screen, body) {
    var titleId = "t-" + screen.id;
    var head = [
      el("h2", { class: "hero-slide-title q-title", id: titleId, text: screen.title }),
      screen.help ? el("p", { class: "hero-slide-desc q-help", text: screen.help }) : null
    ];
    if (kind === "grimorio") {
      return el("div", { class: "ornate-frame lore-panel q-panel is-grimorio" }, [
        el("p", { class: "map-found-banner", text: "Grimório dos mods" })
      ].concat(head, body));
    }
    if (kind === "inventario") {
      var hw = visible().filter(function (q) { return q.step === "hardware"; });
      return el("div", { class: "ornate-frame inventory-panel q-panel is-inventario" }, [
        el("div", { class: "panel-label-row" }, [
          el("span", { text: "INVENTÁRIO DO PC" }),
          el("span", { text: "TELA " + (hw.indexOf(screen) + 1) + "/" + hw.length })
        ])
      ].concat(head, body));
    }
    return el("div", { class: "pixel-notch-card q-panel" }, [teeth()].concat(head, body));
  }

  function renderQuestion(screen) {
    var step = stepMeta(screen.step) || STEPS[0];
    var fields = Core.screenFields(screen);
    var single = screen.type !== "group";

    var refresh = function () {
      fields.forEach(function (f) {
        var box = mount.querySelector('[data-field="' + f.id + '"]');
        if (!box) return;
        box.hidden = !Core.isVisible(f, state.answers);
        var where = box.querySelector(".where-box");
        if (where && f.where) where.replaceWith(whereBox(f));
      });
      if (single && screen.type === "choice") scheduleAdvance(screen.id);
    };
    var boxes = fields.map(function (f) { return renderField(f, screen, refresh); });

    var main;
    if (screen.cards) {
      main = renderCardsScreen(screen, boxes[0]);
    } else {
      var kind = step.id === "mods" ? "grimorio" : step.id === "hardware" ? "inventario" : "notch";
      var panel = questionPanel(kind, screen, boxes.concat([actionsRow(screen)]));
      if (step.id === "quem") {
        var bg = canvas(320, 180, "hero-bg-canvas");
        animate(bg, function (f) { Pixel.drawScene(bg, "vila", f); });
        main = el("div", { class: "hero-stage is-step" }, [
          bg,
          el("div", { class: "hero-vignette" }),
          el("div", { class: "hero-bottom-row" }, [panel])
        ]);
      } else {
        main = panel;
      }
    }

    var section = el("section", { class: "quest-section look-" + step.id }, [
      step.id === "enviar" ? goldParticles(24) : null,
      el("div", { class: "container quest-layout" }, [
        el("div", { class: "quest-main" }, [main]),
        el("aside", { class: "quest-aside" }, [
          renderHud(false),
          el("div", { class: "ornate-frame tip-box" }, [
            el("p", { class: "tip-title", text: "Dica" }),
            el("p", { class: "tip-text", text: tipFor(step.id) })
          ])
        ])
      ])
    ]);

    var focusTarget = single && screen.type === "text" ? boxes[0].querySelector("input, textarea") : null;
    return {
      nodes: [renderStepTop(step.title), section, footer()],
      focus: focusTarget,
      status: "ETAPA " + (Core.stepIndex(STEPS, step.id) + 1) + "/" + STEPS.length
    };
  }

  function pickedLabels() {
    var field = findScreen("estilos");
    return Core.labelFor(field, state.answers.estilos);
  }

  // Estilos: título de seção com losango, grade de cards e painel ciano.
  function renderCardsScreen(screen, box) {
    var spot = canvas(192, 108);
    animate(spot, function (f) {
      var opts = screen.options;
      var ids = (state.answers[screen.id] || []).map(function (v) {
        var o = opts.filter(function (x) { return x.value === v; })[0];
        return o ? o.art : null;
      });
      Pixel.drawSpotlight(spot, ids, f);
    });
    var summary = el("p", { class: "spotlight-text", "aria-live": "polite" });
    var updateSummary = function () {
      var n = (state.answers[screen.id] || []).length;
      summary.textContent = n
        ? "Você marcou " + n + ": " + pickedLabels() + "."
        : "Nada marcado ainda. Toque nos cards acima: quantos quiser.";
      if (REDUCED) Pixel.drawSpotlight(spot, (state.answers[screen.id] || []).map(function (v) {
        var o = screen.options.filter(function (x) { return x.value === v; })[0];
        return o ? o.art : null;
      }), 0);
    };
    // os cards avisam o resumo
    box.querySelector(".style-grid").addEventListener("click", function () { setTimeout(updateSummary, 0); });
    updateSummary();

    return el("div", { class: "cards-screen" }, [
      el("h2", { class: "section-title-pixel", id: "t-" + screen.id, text: screen.title }),
      divider(),
      el("p", { class: "q-lead", text: screen.help }),
      box,
      el("div", { class: "spotlight-banner" }, [
        el("div", { class: "spotlight-media" }, [spot]),
        el("div", { class: "spotlight-copy" }, [
          el("h3", { text: "Seu modpack até agora" }),
          summary,
          actionsRow(screen)
        ])
      ])
    ]);
  }

  function renderIntro() {
    var started = Object.keys(state.answers).length > 0;
    var start = function () { go(started ? firstPending() : visible()[0].id); };
    var resetArmed = false;
    var resetBtn = el("button", {
      type: "button",
      class: "btn-pill-outline",
      onclick: function () {
        if (!resetArmed) {
          resetArmed = true;
          resetBtn.textContent = "certeza? toque de novo para apagar";
          return;
        }
        state = Core.createState();
        returnToReview = false;
        save();
        render();
      }
    }, ["começar do zero"]);

    var bg = canvas(320, 180, "hero-bg-canvas");
    animate(bg, function (f) { Pixel.drawScene(bg, heroScene, f); });

    var scenes = [
      { id: "vila", label: "A VILA" },
      { id: "caverna", label: "A CAVERNA" },
      { id: "portal", label: "O PORTAL" }
    ];
    var thumbs = el("div", { class: "hero-thumbs", role: "group", "aria-label": "Trocar a cena do fundo" });
    scenes.forEach(function (sc) {
      var c = canvas(64, 36, "thumb-canvas");
      Pixel.drawScene(c, sc.id, 6);
      var btn = el("button", {
        type: "button",
        class: "hero-thumb-btn" + (heroScene === sc.id ? " active" : ""),
        "aria-pressed": heroScene === sc.id ? "true" : "false",
        "aria-label": "Cena: " + sc.label.toLowerCase(),
        onclick: function () {
          heroScene = sc.id;
          Pixel.drawScene(bg, heroScene, frame);
          Array.prototype.forEach.call(thumbs.children, function (b) {
            var on = b === btn;
            b.classList.toggle("active", on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
          });
        }
      }, [c, el("span", { class: "hero-thumb-label", text: sc.label })]);
      thumbs.appendChild(btn);
    });

    var title = el("h1", { class: "hero-super-title", tabindex: "-1", text: "Craft das Férias" });

    var hero = el("section", { class: "hero-wrapper" }, [
      el("div", { class: "container" }, [
        title,
        el("div", { class: "hero-stage" }, [
          bg,
          el("div", { class: "hero-vignette" }),
          el("div", { class: "hero-top-row" }, [
            el("div", { class: "gallery-notch" }, [
              el("p", { text: "O Gabriel vai abrir um servidor de Minecraft com mods para a turma jogar junto nas férias. Suas respostas escolhem o que vai ter no jogo e garantem que ele rode liso no seu computador." }),
              el("div", { class: "gallery-notch-actions" }, [
                el("button", { type: "button", class: "btn-pill-cream", onclick: start }, [started ? "continuar" : "bora começar"]),
                started ? resetBtn : el("a", { class: "btn-pill-outline", href: "#como-funciona" }, ["como funciona"])
              ])
            ]),
            renderHud(true)
          ]),
          el("div", { class: "hero-bottom-row" }, [
            el("div", { class: "pixel-notch-card" }, [
              teeth(),
              el("h2", { class: "hero-slide-title", text: "Monte o modpack das férias com a gente!" }),
              el("p", { class: "hero-slide-desc", text: "Seis etapas rápidas: quem é você, seu estilo, mods, ritmo, computador e enviar. Uns 5 minutos, e dá para voltar e mudar qualquer resposta." }),
              el("button", { type: "button", class: "btn-mc-green", onclick: start }, [el("span", { text: started ? "continuar de onde parei" : "bora começar" }), arrow()])
            ]),
            thumbs
          ])
        ]),
        renderTabs()
      ])
    ]);

    var parts = [
      { tag: "Parte 1", scene: "construcao", art: "pc", title: "Você responde", text: "Este questionário: do estilo de jogo ao computador de cada um." },
      { tag: "Parte 2", scene: "magia", art: "magia", title: "O modpack nasce", text: "O Gabriel junta as respostas e monta um modpack que roda no PC mais fraco da turma." },
      { tag: "Parte 3", scene: "aventura", art: "avatar", title: "Clicar e jogar", text: "Um programa próprio: você só entra e clica em jogar, com conta original ou não." }
    ];
    var how = el("section", { class: "games-section", id: "como-funciona" }, [
      el("div", { class: "container" }, [
        el("h2", { class: "section-title-pixel", text: "Como funciona" }),
        divider(),
        el("div", { class: "games-grid how-grid" }, parts.map(function (p) {
          var c = canvas(32, 32, "game-canvas");
          Pixel.drawCover(c, p.scene, p.art);
          return el("article", { class: "game-card ornate-frame" }, [
            el("div", { class: "game-cover-wrap" }, [el("span", { class: "game-cover-badge", text: p.tag }), c]),
            el("div", { class: "game-card-body" }, [
              el("h3", { class: "game-title", text: p.title }),
              el("p", { class: "game-meta", text: p.text })
            ])
          ]);
        }))
      ])
    ]);

    var strip = el("section", { class: "marketplace-section" }, [
      goldParticles(28),
      el("div", { class: "container" }, [
        el("div", { class: "gold-strip" }, [
          el("div", { class: "marketplace-intro" }, [
            el("h2", { text: "Partiu?" }),
            el("p", { text: "Uma etapa por tela. Seu progresso fica salvo neste navegador: dá para fechar e continuar depois." })
          ]),
          el("button", { type: "button", class: "btn-mc-gold", onclick: start }, [el("span", { text: started ? "continuar" : "começar agora" }), arrow()])
        ])
      ])
    ]);

    return { nodes: [hero, how, strip, footer()], focus: title, status: STEPS.length + " ETAPAS" };
  }

  function reviewValue(field) {
    var value = Core.labelFor(field, state.answers[field.id]);
    if (field.cards && Array.isArray(state.answers[field.id]) && state.answers[field.id].length) {
      var chips = el("span", { class: "review-chips" });
      field.options.forEach(function (o) {
        if (state.answers[field.id].indexOf(o.value) === -1) return;
        var c = canvas(16, 16);
        Pixel.drawIcon(c, o.art);
        chips.appendChild(el("span", { class: "review-chip" }, [c, el("span", { text: o.label })]));
      });
      return el("dd", {}, [chips]);
    }
    return el("dd", { class: value ? "" : "is-empty", text: value || "sem resposta" });
  }

  function renderReview() {
    var list = visible();
    var cards = STEPS.map(function (step) {
      var screens = list.filter(function (s) { return s.step === step.id; });
      if (!screens.length) return null;
      var body = [];
      screens.forEach(function (screen) {
        var rows = el("dl", { class: "review" });
        Core.visibleFields(screen, state.answers).forEach(function (f) {
          rows.appendChild(el("div", { class: "review-row" }, [
            el("dt", { text: f.short || f.title || f.label }),
            reviewValue(f)
          ]));
        });
        body.push(rows);
        body.push(el("button", {
          type: "button",
          class: "btn-pill-outline is-small btn-edit",
          "aria-label": "Editar: " + (screen.title || step.label),
          onclick: function () { returnToReview = true; go(screen.id); }
        }, ["editar"]));
      });
      return el("article", { class: "addon-card review-card" }, [
        el("div", { class: "review-head" }, [icon(step.icon), el("span", { class: "addon-tag", text: step.label })])
      ].concat(body));
    });

    var status = el("p", { class: "send-status", role: "status", "aria-live": "polite" });
    var sendBtn = el("button", { type: "button", class: "btn-mc-gold is-big", onclick: function () { send(sendBtn, status); } },
      [el("span", { text: "enviar respostas" }), arrow()]);

    var section = el("section", { class: "marketplace-section review-section" }, [
      goldParticles(30),
      el("div", { class: "container marketplace-layout" }, [
        el("div", { class: "marketplace-intro" }, [
          el("h2", { id: "t-review", text: "Confere aí" }),
          el("p", { text: "Está tudo certo? Toque em \"editar\" para mudar qualquer resposta antes de enviar." }),
          sendBtn,
          status,
          renderHud(true)
        ]),
        el("div", { class: "review-track" }, cards)
      ])
    ]);
    return { nodes: [renderStepTop("Revisão"), section, footer()], focus: null, status: "REVISÃO" };
  }

  function send(btn, status) {
    if (sending) return;
    var pending = Core.firstPendingScreen(QUESTIONS, state.answers);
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
      return el("button", { type: "button", class: primary ? "btn-mc-gold" : "btn-pill-outline", onclick: download },
        [el("span", { text: "baixar minhas respostas (.json)" }), primary ? arrow() : null]);
    };
    var editBtn = el("button", { type: "button", class: "btn-pill-outline", onclick: function () { go("review"); } },
      ["mudar alguma resposta e enviar de novo"]);

    var big, title, texts, buttons;
    if (result === "sent") {
      big = "Valeu!";
      title = "Resposta enviada!";
      texts = [
        "Valeu" + (nick ? ", " + nick : "") + "! O Gabriel vai juntar as respostas da turma e montar o modpack.",
        "Se mudar de ideia, é só enviar de novo: vale a última resposta."
      ];
      buttons = [downloadBtn(false), editBtn];
    } else if (result === "failed") {
      big = "Ops";
      title = "Não deu para enviar";
      texts = [
        "Parece que a internet falhou no caminho. Calma: suas respostas estão guardadas neste navegador.",
        "Tente de novo daqui a pouco. Se continuar sem ir, baixe o arquivo e mande para o Gabriel."
      ];
      var status = el("p", { class: "send-status", role: "status", "aria-live": "polite" });
      var retry = el("button", { type: "button", class: "btn-mc-green", onclick: function () { send(retry, status); } },
        [el("span", { text: "tentar de novo" }), arrow()]);
      buttons = [retry, status, downloadBtn(false), editBtn];
    } else {
      big = "Salvo";
      title = "Salvo aqui";
      texts = [
        "Sua resposta ficou salva neste navegador" + (nick ? ", " + nick : "") + ".",
        "Baixe o arquivo abaixo e mande para o Gabriel no grupo."
      ];
      buttons = [downloadBtn(true), editBtn];
    }

    var bg = canvas(320, 180, "hero-bg-canvas");
    animate(bg, function (f) { Pixel.drawScene(bg, result === "sent" ? "portal" : "vila", f); });
    var h = el("h1", { class: "hero-super-title", tabindex: "-1", text: big });
    var hero = el("section", { class: "hero-wrapper" }, [
      el("div", { class: "container" }, [
        h,
        el("div", { class: "hero-stage is-done" }, [
          bg,
          el("div", { class: "hero-vignette" }),
          el("div", { class: "hero-top-row" }, [el("span"), renderHud(true)]),
          el("div", { class: "hero-bottom-row" }, [
            el("div", { class: "pixel-notch-card done-card is-" + result }, [
              teeth(),
              el("h2", { class: "hero-slide-title", text: title })
            ].concat(texts.map(function (t) { return el("p", { class: "hero-slide-desc", text: t }); }))
              .concat([el("div", { class: "done-actions" }, buttons)]))
          ])
        ])
      ])
    ]);
    var strip = el("section", { class: "marketplace-section is-thin", "aria-hidden": "true" }, [goldParticles(24)]);
    return { nodes: [hero, strip, footer()], focus: h, status: result === "sent" ? "ENVIADO" : "SALVO" };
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
    setHeaderStatus(view.status || "");
    window.scrollTo(0, 0);
    var focus = view.focus && view.focus.isConnected ? view.focus : stage.querySelector("h1");
    if (focus) {
      try { focus.focus({ preventScroll: true }); } catch (e) { /* sem foco, sem problema */ }
    }
  }

  render();
})();
