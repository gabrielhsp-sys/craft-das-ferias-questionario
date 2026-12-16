/*
 * Pixel art desenhada em <canvas class="pixel-art"> por JS, como em
 * refs/html/code(2).html: nada de imagem externa. O CSS escala o canvas com
 * image-rendering: pixelated.
 *
 *   SPRITES  - desenhos 16x16 (um por estilo, mais avatar e ícones das abas);
 *              cada linha tem 16 letras, "." é transparente, as outras letras
 *              vêm da paleta do sprite
 *   COVERS   - fundo de cada card de estilo (céu, chão, enfeite)
 *   drawCover(canvas, id, sprite)  capa 32x32 do card: cena + sprite
 *   drawIcon(canvas, id)           só o sprite, fundo transparente
 *   drawAvatar(canvas, nick)       personagem do HUD; a cor da roupa sai do nick
 *   drawScene(canvas, nome, frame) cena grande (abertura e etapas): vila, caverna, portal
 *   drawSpotlight(canvas, ids, f)  vitrine com brilho ciano dos estilos marcados
 *   spriteSvg(id)                  SVG monocromático (currentColor) para a barra de abas
 */
(function (root) {
  var O = "#14110f"; // contorno

  var SPRITES = {
    // aventura: baú de tesouro
    aventura: {
      pal: { o: O, b: "#b07a3c", B: "#7a4f24", y: "#f5c742" },
      rows: [
        "................",
        "......y..y......",
        "..oooooooooooo..",
        "..obbbbbbbbbbo..",
        "..obBBBBBBBBbo..",
        "..obBBBBBBBBbo..",
        "..oooooyyooooo..",
        "..obbbbyybbbbo..",
        "..obBBBooBBBbo..",
        "..obBBBBBBBBbo..",
        "..obBBBBBBBBbo..",
        "..obBBBBBBBBbo..",
        "..obbbbbbbbbbo..",
        "..oooooooooooo..",
        "................",
        "................"
      ]
    },
    // exploração: mapa com X
    exploracao: {
      pal: { o: O, p: "#ebe8c6", P: "#c9c49a", g: "#55b835", d: "#9c6b3c", b: "#3a86c8", r: "#c83e3e" },
      rows: [
        "................",
        "..oooooooooooo..",
        "..oppppppppppo..",
        "..opggpppppPpo..",
        "..opgggdpppppo..",
        "..oppgppdppppo..",
        "..opppppdppppo..",
        "..oppppppdpppo..",
        "..opbbppdrprpo..",
        "..opbbbppprppo..",
        "..oppbppprprpo..",
        "..oppppppppppo..",
        "..oPppppppppPo..",
        "..oooooooooooo..",
        "................",
        "................"
      ]
    },
    // magia: poção
    magia: {
      pal: { o: O, k: "#8a5a32", g: "#cfe9f2", w: "#ffffff", p: "#b35cff", P: "#7a2fc4" },
      rows: [
        "................",
        "......oooo......",
        "......okko......",
        ".....oooooo.....",
        "......ogwo......",
        "......ogwo......",
        ".....oggggo.....",
        "....oppwpppo....",
        "...opwppppppo...",
        "...opwppppppo...",
        "...oppppppPPo...",
        "...oppppppPPo...",
        "...opppppPPPo...",
        "....opppPPPo....",
        ".....oooooo.....",
        "................"
      ]
    },
    // tecnologia e máquinas: engrenagem
    tecnologia: {
      pal: { o: O, i: "#b8b8b0", I: "#7d7d76" },
      rows: [
        "................",
        "......oooo......",
        "..oo..oiio..oo..",
        "..oiooiiiiooio..",
        "...oiiiiiiiio...",
        "...oiiiooiiio...",
        ".ooiiio..oiiioo.",
        ".oiiio....oIiio.",
        ".oiiio....oIIio.",
        ".ooiiio..oIIioo.",
        "...oiiiooIIIo...",
        "...oiiiIIIIIo...",
        "..oiooIIIIooio..",
        "..oo..oIIo..oo..",
        "......oooo......",
        "................"
      ]
    },
    // construção e decoração: bloco de tijolo
    construcao: {
      pal: { o: O, b: "#c0583a", B: "#94402a", m: "#d9cfb0" },
      rows: [
        "................",
        ".oooooooooooooo.",
        ".obbbbbmbbbbbbo.",
        ".oBBBBBmBBBBBBo.",
        ".ommmmmmmmmmmmo.",
        ".obbmbbbbbbmbbo.",
        ".oBBmBBBBBBmBBo.",
        ".ommmmmmmmmmmmo.",
        ".obbbbbmbbbbbbo.",
        ".oBBBBBmBBBBBBo.",
        ".ommmmmmmmmmmmo.",
        ".obbmbbbbbbmbbo.",
        ".oBBmBBBBBBmBBo.",
        ".oooooooooooooo.",
        "................",
        "................"
      ]
    },
    // chefões e RPG: caveira de chefe com coroa
    chefoes: {
      pal: { o: O, y: "#f5c742", w: "#ebe8c6", r: "#ff4a3a" },
      rows: [
        "................",
        "....y..yy..y....",
        "....yy.yy.yy....",
        "....yyyyyyyy....",
        "...oooooooooo...",
        "..owwwwwwwwwwo..",
        "..owwwwwwwwwwo..",
        "..owoowwwwoowo..",
        "..oworwwwwrowo..",
        "..owwwwoowwwwo..",
        "..owwwwwwwwwwo..",
        "...owwwwwwwwo...",
        "....owowwowo....",
        "....oooooooo....",
        "................",
        "................"
      ]
    },
    // sobrevivência difícil: coração hardcore
    sobrevivencia: {
      pal: { o: O, r: "#c83e3e", R: "#7e1f1f", w: "#ffb0a8" },
      rows: [
        "................",
        "................",
        "...ooo....ooo...",
        "..orrro..orrro..",
        ".orwrrroorrrrro.",
        ".orwrrrrrrrrrro.",
        ".orrrrrrrrrrrRo.",
        ".orrrrrrrrrrRRo.",
        "..orrrrrrrrRRo..",
        "...orrrrrrRRo...",
        "....orrrrRRo....",
        ".....orrRRo.....",
        "......oRRo......",
        ".......oo.......",
        "................",
        "................"
      ]
    },
    // fazenda e culinária: trigo
    fazenda: {
      pal: { y: "#f5c742", Y: "#c99a2e", g: "#5f9e2f", d: "#7a5230", D: "#5a3a20" },
      rows: [
        "................",
        "...y....y....y..",
        "..yYy..yYy..yYy.",
        "..yYy..yYy..yYy.",
        "...Yy...Yy...Yy.",
        "..yYy..yYy..yYy.",
        "...Yy...Yy...Yy.",
        "...g....g....g..",
        "...g....g....g..",
        "...gg...g...gg..",
        "....g..ggg..g...",
        "....gg.ggg.gg...",
        ".....ggggggg....",
        "dddddddddddddddd",
        "dDddDddDddDddDdd",
        "DDDDDDDDDDDDDDDD"
      ]
    },
    // novas dimensões: portal
    dimensoes: {
      pal: { o: "#0b0716", O: "#2a1f3d", p: "#9b4dff", P: "#5d1fb3", w: "#e3c8ff" },
      rows: [
        "................",
        "...oooooooooo...",
        "...oOOOOOOOOo...",
        "...oOppPpppOo...",
        "...oOpPppPpOo...",
        "...oOppwpPpOo...",
        "...oOPpppwpOo...",
        "...oOpPwppPOo...",
        "...oOppPpwpOo...",
        "...oOwppPppOo...",
        "...oOpPppPpOo...",
        "...oOppPpppOo...",
        "...oOpppwPpOo...",
        "...oOOOOOOOOo...",
        "...oooooooooo...",
        "................"
      ]
    },
    // criaturas novas: bicho de gosma
    criaturas: {
      pal: { o: O, g: "#7ee85f", G: "#46a358", w: "#ffffff" },
      rows: [
        "................",
        "................",
        "...oooooooooo...",
        "..oggggggggggo..",
        "..ogGGGGGGGGgo..",
        "..ogGGGGGGGGgo..",
        "..ogGooGGooGgo..",
        "..ogGowGGowGgo..",
        "..ogGGGGGGGGgo..",
        "..ogGGGooGGGgo..",
        "..ogGGGGGGGGgo..",
        "..oggggggggggo..",
        "...oooooooooo...",
        "................",
        "................",
        "................"
      ]
    },
    // armas e combate: espada
    combate: {
      pal: { o: O, l: "#9fe6ff", w: "#ffffff", g: "#f5c742", h: "#7a4f24" },
      rows: [
        "................",
        ".............oo.",
        "............olwo",
        "...........olwo.",
        "..........olwo..",
        ".........olwo...",
        "........olwo....",
        "...o...olwo.....",
        "...og.olwo......",
        "....gglwo.......",
        ".....ggo........",
        "....hhgg........",
        "...hho.go.......",
        ".ohho...........",
        ".oho............",
        "..o............."
      ]
    },
    // transporte: carrinho no trilho
    transporte: {
      pal: { o: O, i: "#b8b8b0", I: "#5c5c58", K: "#3a3a3a", s: "#d9d9d0", h: "#7a5230" },
      rows: [
        "................",
        "................",
        "................",
        "..oooooooooooo..",
        "..oiiiiiiiiiio..",
        "..oiIIIIIIIIio..",
        "..oiIIIIIIIIio..",
        "..oiiiiiiiiiio..",
        "...oooooooooo...",
        "...oKo....oKo...",
        "....o......o....",
        "ssssssssssssssss",
        "hh..hh..hh..hh..",
        "hh..hh..hh..hh..",
        "................",
        "................"
      ]
    },
    // terror: fantasma
    terror: {
      pal: { o: O, w: "#e8f0ff" },
      rows: [
        "................",
        ".....oooooo.....",
        "....owwwwwwo....",
        "...owwwwwwwwo...",
        "..owwwwwwwwwwo..",
        "..owwoowwoowwo..",
        "..owwoowwoowwo..",
        "..owwwwwwwwwwo..",
        "..owwwwoowwwwo..",
        "..owwwwoowwwwo..",
        "..owwwwwwwwwwo..",
        "..owwwwwwwwwwo..",
        "..owwwwwwwwwwo..",
        "..owo.owwo.owo..",
        "..oo...oo...oo..",
        "................"
      ]
    },
    // personagem do HUD (T = roupa, muda com o nick)
    avatar: {
      pal: { o: O, h: "#3b2820", s: "#e0b088", e: "#161412", m: "#9c5a3c", T: "#3c8527", P: "#2d4691", k: "#3a3a3a" },
      rows: [
        "................",
        "....oooooooo....",
        "....ohhhhhho....",
        "....ohssssho....",
        "....osesseso....",
        "....osssssso....",
        "....ossmmsso....",
        "....oooooooo....",
        "...oTTTTTTTTo...",
        "..osTTTTTTTTso..",
        "..osTTTTTTTTso..",
        "..ooPPPPPPPPoo..",
        "....oPPooPPo....",
        "....oPPooPPo....",
        "....okkookko....",
        "....oooooooo...."
      ]
    },
    // ícones das abas
    relogio: {
      pal: { o: O, y: "#f5c742", w: "#ebe8c6" },
      rows: [
        "................",
        ".....oooooo.....",
        "...ooyyyyyyoo...",
        "..oyywwwwwwyyo..",
        "..oywwwowwwwyo..",
        ".oywwwwowwwwwyo.",
        ".oywwwwowwwwwyo.",
        ".oywwwwoooowwyo.",
        ".oywwwwwwwwwwyo.",
        ".oywwwwwwwwwwyo.",
        "..oywwwwwwwwyo..",
        "..oyywwwwwwyyo..",
        "...ooyyyyyyoo...",
        ".....oooooo.....",
        "................",
        "................"
      ]
    },
    pc: {
      pal: { o: O, f: "#8c8880", b: "#2a5d9e", w: "#cfe9f2", g: "#55b835", d: "#6e4b30" },
      rows: [
        "................",
        ".oooooooooooooo.",
        ".offffffffffffo.",
        ".ofbbbbbbbbbbfo.",
        ".ofbbbbbbbbwbfo.",
        ".ofbbbbbbbbbbfo.",
        ".ofbbbbbbbbbbfo.",
        ".ofggggggggggfo.",
        ".ofddddddddddfo.",
        ".offffffffffffo.",
        ".oooooooooooooo.",
        "......offo......",
        "......offo......",
        "....oooooooo....",
        "....offffffo....",
        "....oooooooo...."
      ]
    }
  };
  // aliases usados pelas abas
  SPRITES.espada = SPRITES.combate;
  SPRITES.pocao = SPRITES.magia;
  SPRITES.bau = SPRITES.aventura;

  // Fundo de cada card: céu (topo, base), chão (grama, terra), enfeite.
  var COVERS = {
    aventura: { sky: ["#5bb8ff", "#a8dcff"], ground: ["#55b835", "#6e4b30"], deco: "clouds" },
    exploracao: { sky: ["#2a3f66", "#7a96c4"], ground: ["#4f7a3a", "#5a4030"], deco: "hills" },
    magia: { sky: ["#1d1036", "#53308a"], ground: ["#2f6b4a", "#2a1f3a"], deco: "stars" },
    tecnologia: { sky: ["#22313f", "#4ca1af"], ground: ["#6b6b66", "#3e3e3a"], deco: "smoke" },
    construcao: { sky: ["#ff9f5a", "#ffe0a3"], ground: ["#55b835", "#6e4b30"], deco: "sun" },
    chefoes: { sky: ["#241029", "#6a1f3f"], ground: ["#3d1c2e", "#24101c"], deco: "embers" },
    sobrevivencia: { sky: ["#140f10", "#4a1717"], ground: ["#3b3b3b", "#1d1617"], deco: "embers" },
    fazenda: { sky: ["#8fd3ff", "#e0f4ff"], ground: ["#7a5230", "#5a3a20"], deco: "sun" },
    dimensoes: { sky: ["#07061a", "#2a0f3f"], ground: ["#3a2a4a", "#1a1026"], deco: "stars" },
    criaturas: { sky: ["#0e241b", "#2d6b4a"], ground: ["#3b8c26", "#4f3320"], deco: "fireflies" },
    combate: { sky: ["#47211f", "#e8792f"], ground: ["#261412", "#1a0e0d"], deco: "sun" },
    transporte: { sky: ["#42a5f5", "#b8e0ff"], ground: ["#6b6b66", "#4a4a46"], deco: "clouds" },
    terror: { sky: ["#050811", "#1a2333"], ground: ["#1d2420", "#0d1110"], deco: "fog" }
  };

  // Gerador pseudoaleatório fixo, para o enfeite sair igual em toda abertura.
  function seeded(seed) {
    var s = 0;
    for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function ctxOf(canvas) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    var ctx = canvas.getContext("2d");
    if (ctx) ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  }

  function drawSprite(ctx, sprite, ox, oy, scale, override) {
    if (!sprite) return;
    scale = scale || 1;
    var pal = sprite.pal;
    for (var y = 0; y < sprite.rows.length; y++) {
      var row = sprite.rows[y];
      for (var x = 0; x < row.length; x++) {
        var ch = row.charAt(x);
        if (ch === ".") continue;
        var color = (override && override[ch]) || pal[ch];
        if (color) px(ctx, ox + x * scale, oy + y * scale, scale, scale, color);
      }
    }
  }

  // Céu em faixas (sem degradê liso, para parecer pixel).
  function bandedSky(ctx, w, h, top, bottom, bands) {
    var a = hex(top), b = hex(bottom);
    for (var i = 0; i < bands; i++) {
      var t = bands === 1 ? 0 : i / (bands - 1);
      var c = "rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," + Math.round(a[1] + (b[1] - a[1]) * t) + "," + Math.round(a[2] + (b[2] - a[2]) * t) + ")";
      px(ctx, 0, (h / bands) * i, w, h / bands + 1, c);
    }
  }

  function hex(c) {
    var n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  // spriteId opcional: outro desenho sobre o fundo de "id".
  function drawCover(canvas, id, spriteId) {
    var ctx = ctxOf(canvas);
    if (!ctx) return;
    var w = canvas.width, h = canvas.height;
    var cov = COVERS[id] || { sky: ["#252525", "#474744"], ground: ["#3c8527", "#6e4b30"], deco: "stars" };
    var rnd = seeded(id);
    ctx.clearRect(0, 0, w, h);
    bandedSky(ctx, w, h * 0.78, cov.sky[0], cov.sky[1], 6);

    if (cov.deco === "stars" || cov.deco === "fireflies") {
      for (var s = 0; s < 9; s++) px(ctx, Math.floor(rnd() * w), Math.floor(rnd() * h * 0.6), 1, 1, cov.deco === "stars" ? "#fff5cc" : "#f6f0a6");
    } else if (cov.deco === "clouds") {
      px(ctx, 3, 4, 8, 2, "#ffffff"); px(ctx, 5, 3, 4, 1, "#ffffff");
      px(ctx, 21, 7, 7, 2, "#eaf7ff");
    } else if (cov.deco === "sun") {
      px(ctx, 24, 3, 5, 5, "#ffe066"); px(ctx, 25, 4, 3, 3, "#fff3b0");
    } else if (cov.deco === "embers") {
      for (var e = 0; e < 8; e++) px(ctx, Math.floor(rnd() * w), Math.floor(rnd() * h * 0.7), 1, 1, e % 2 ? "#f5c742" : "#d6523e");
    } else if (cov.deco === "hills") {
      px(ctx, 0, 17, 12, 8, "#3f5f7a"); px(ctx, 9, 14, 10, 11, "#4a6d8a"); px(ctx, 20, 16, 12, 9, "#3f5f7a");
    } else if (cov.deco === "smoke") {
      px(ctx, 25, 9, 3, 16, "#3e3e3a"); px(ctx, 24, 5, 3, 3, "#9aa4a8"); px(ctx, 26, 2, 3, 2, "#c5ccce");
    } else if (cov.deco === "fog") {
      px(ctx, 0, 18, 32, 2, "rgba(200, 220, 255, 0.10)"); px(ctx, 4, 21, 26, 2, "rgba(200, 220, 255, 0.08)");
      px(ctx, 26, 3, 3, 3, "#e8e4c8");
    }

    var gy = Math.round(h * 0.78);
    px(ctx, 0, gy, w, 2, cov.ground[0]);
    px(ctx, 0, gy + 2, w, h - gy - 2, cov.ground[1]);
    for (var d = 0; d < 6; d++) px(ctx, Math.floor(rnd() * w), gy + 3 + Math.floor(rnd() * (h - gy - 4)), 1, 1, "rgba(0,0,0,0.25)");

    // sombra e o desenho do estilo
    px(ctx, 10, gy - 1, 12, 1, "rgba(0,0,0,0.35)");
    drawSprite(ctx, SPRITES[spriteId || id], 8, gy - 16, 1);
  }

  function drawIcon(canvas, id) {
    var ctx = ctxOf(canvas);
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var scale = Math.max(1, Math.floor(Math.min(canvas.width, canvas.height) / 16));
    var off = Math.floor((canvas.width - 16 * scale) / 2);
    drawSprite(ctx, SPRITES[id], off, Math.floor((canvas.height - 16 * scale) / 2), scale);
  }

  var SHIRTS = ["#3c8527", "#3a86c8", "#c83e3e", "#b35cff", "#f5c742", "#22a6b3", "#e8792f", "#ebe8c6"];

  function drawAvatar(canvas, nick) {
    var ctx = ctxOf(canvas);
    if (!ctx) return;
    var w = canvas.width, h = canvas.height;
    var name = String(nick || "").trim();
    var shirt = SHIRTS[0];
    if (name) {
      var n = 0;
      for (var i = 0; i < name.length; i++) n = (n * 31 + name.charCodeAt(i)) >>> 0;
      shirt = SHIRTS[n % SHIRTS.length];
    }
    px(ctx, 0, 0, w, h, "#241c1a");
    var scale = Math.max(1, Math.floor(Math.min(w, h) / 16));
    drawSprite(ctx, SPRITES.avatar, Math.floor((w - 16 * scale) / 2), Math.floor((h - 16 * scale) / 2), scale, { T: shirt });
  }

  // ------------------------------------------------------------ cenas grandes

  function drawScene(canvas, scene, frame) {
    var ctx = ctxOf(canvas);
    if (!ctx) return;
    // frame é contínuo (pode ser fracionado): movimento suave usa frame, piscadas usam fi.
    frame = frame || 0;
    var fi = Math.floor(frame);
    var w = canvas.width, h = canvas.height;
    var p = function (x, y, rw, rh, c) { px(ctx, x, y, rw, rh, c); };
    ctx.clearRect(0, 0, w, h);

    if (scene === "caverna") {
      p(0, 0, w, h, "#12100f");
      // paredes de pedra em blocos
      for (var by = 0; by < 6; by++) {
        for (var bx = 0; bx < 12; bx++) {
          var shade = ((bx * 7 + by * 13) % 5);
          p(bx * (w / 12), by * (h / 9), w / 12 - 1, h / 9 - 1, ["#2a2725", "#262321", "#302c29", "#2d2a27", "#24211f"][shade]);
        }
      }
      // minérios
      [[0.12, 0.18, "#4ce0ff"], [0.7, 0.1, "#f5c742"], [0.86, 0.36, "#4ce0ff"], [0.3, 0.42, "#c83e3e"], [0.55, 0.28, "#f5c742"]].forEach(function (o) {
        p(w * o[0], h * o[1], w * 0.03, h * 0.04, o[2]);
        p(w * o[0] + w * 0.035, h * o[1] + h * 0.05, w * 0.02, h * 0.03, o[2]);
      });
      // chão e lava brilhando
      p(0, h * 0.68, w, h * 0.32, "#1c1a18");
      var glow = Math.sin(frame * 0.15) * 0.5 + 0.5;
      p(w * 0.52, h * 0.74, w * 0.4, h * 0.14, "#ff7b24");
      p(w * 0.56, h * 0.76, w * 0.3, h * 0.06, glow > 0.5 ? "#ffd166" : "#ffb347");
      p(w * 0.5, h * 0.62, w * 0.44, h * 0.1, "rgba(255, 123, 36, " + (0.12 + glow * 0.1).toFixed(2) + ")");
      // tochas
      [0.18, 0.42].forEach(function (tx, i) {
        p(w * tx, h * 0.44, w * 0.012, h * 0.12, "#7a4f24");
        p(w * tx - w * 0.004, h * 0.4, w * 0.02, h * 0.05, (fi + i * 3) % 6 < 3 ? "#ffd166" : "#ff9914");
      });
      // personagem com picareta
      p(w * 0.28, h * 0.5, w * 0.04, h * 0.07, "#d69d72");
      p(w * 0.28, h * 0.57, w * 0.04, h * 0.07, "#22a6b3");
      p(w * 0.28, h * 0.64, w * 0.04, h * 0.05, "#2d4691");
      p(w * 0.33, h * 0.5 + (fi % 8 < 4 ? 0 : 2), w * 0.04, h * 0.015, "#9fe6ff");
      // gotas caindo
      for (var g = 0; g < 10; g++) {
        p((g * 31) % w, ((g * 17 + frame * 2) % (h * 0.68)), 1, 3, "rgba(159, 230, 255, 0.45)");
      }
      return;
    }

    if (scene === "portal") {
      p(0, 0, w, h, "#07061a");
      for (var s = 0; s < 40; s++) p((s * 53) % w, (s * 29) % (h * 0.6), 1, 1, s % 3 ? "#fff5cc" : "#9fe6ff");
      // lua
      p(w * 0.12, h * 0.1, w * 0.06, w * 0.06, "#e8e4c8");
      p(w * 0.13, h * 0.12, w * 0.02, w * 0.02, "#c9c49a");
      // chão
      p(0, h * 0.74, w, h * 0.04, "#3b8c26");
      p(0, h * 0.78, w, h * 0.22, "#4f3320");
      // portal
      var fx = w * 0.4, fy = h * 0.24, fw = w * 0.2, fh = h * 0.5;
      p(fx, fy, fw, fh, "#1a1026");
      p(fx + w * 0.025, fy + h * 0.04, fw - w * 0.05, fh - h * 0.04, "#5d1fb3");
      for (var k = 0; k < 18; k++) {
        var yy = fy + h * 0.04 + ((k * 11 + frame * 1.5) % (fh - h * 0.06));
        var xx = fx + w * 0.03 + ((k * 7) % (fw - w * 0.07));
        p(xx, yy, w * 0.012, h * 0.025, k % 2 ? "#b35cff" : "#e3c8ff");
      }
      p(fx - w * 0.04, fy + fh - h * 0.02, fw + w * 0.08, h * 0.02, "rgba(179, 92, 255, 0.35)");
      // dois jogadores olhando
      [[0.22, "#c83e3e"], [0.72, "#f5c742"]].forEach(function (pl) {
        p(w * pl[0], h * 0.54, w * 0.035, h * 0.07, "#d69d72");
        p(w * pl[0], h * 0.61, w * 0.035, h * 0.08, pl[1]);
        p(w * pl[0], h * 0.69, w * 0.035, h * 0.05, "#2d4691");
      });
      return;
    }

    // vila (padrão): fim de tarde, casa, árvores, fogueira e amigos
    var grad = ctx._vilaGrad;
    if (!grad || ctx._vilaGradH !== h) {
      grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#1b1433");
      grad.addColorStop(0.45, "#6a2f4f");
      grad.addColorStop(0.75, "#e8792f");
      grad.addColorStop(1, "#ffd166");
      ctx._vilaGrad = grad;
      ctx._vilaGradH = h;
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // estrelas aparecendo
    for (var st = 0; st < 24; st++) p((st * 47) % w, (st * 13) % (h * 0.3), 1, 1, (st + Math.floor(fi / 6)) % 5 ? "#fff5cc" : "#f5c742");
    // sol se pondo
    p(w * 0.64, h * 0.42, w * 0.1, w * 0.1, "#ffb347");
    p(w * 0.655, h * 0.45, w * 0.07, w * 0.07, "#ffe066");
    // morros ao fundo
    p(0, h * 0.5, w * 0.3, h * 0.2, "#3a2240");
    p(w * 0.22, h * 0.46, w * 0.3, h * 0.24, "#432848");
    p(w * 0.75, h * 0.48, w * 0.25, h * 0.22, "#3a2240");
    // chão
    p(0, h * 0.68, w, h * 0.05, "#3c8527");
    p(0, h * 0.73, w, h * 0.27, "#5a3a22");
    for (var d = 0; d < 30; d++) p((d * 37) % w, h * 0.75 + ((d * 19) % (h * 0.23)), 2, 2, "#4a2f1b");
    // casa
    p(w * 0.06, h * 0.46, w * 0.18, h * 0.22, "#9c6b3c");
    p(w * 0.04, h * 0.4, w * 0.22, h * 0.07, "#6e3b2a");
    p(w * 0.08, h * 0.34, w * 0.14, h * 0.07, "#7d4532");
    p(w * 0.13, h * 0.56, w * 0.04, h * 0.12, "#4f3320");
    p(w * 0.08, h * 0.5, w * 0.035, h * 0.05, fi % 20 < 18 ? "#ffd166" : "#ffb347");
    // árvores
    [[0.3, 0.38], [0.86, 0.34], [0.94, 0.42]].forEach(function (t) {
      p(w * t[0] + w * 0.025, h * t[1] + h * 0.14, w * 0.025, h * 0.16, "#4f3320");
      p(w * t[0] - w * 0.01, h * t[1], w * 0.09, h * 0.15, "#2f6b26");
      p(w * t[0], h * t[1] - h * 0.04, w * 0.07, h * 0.05, "#3b8c26");
    });
    // fogueira com faíscas
    var cx = w * 0.52, cy = h * 0.66;
    p(cx - w * 0.03, cy, w * 0.07, h * 0.025, "#4f3320");
    var flick = fi % 4;
    p(cx - w * 0.015, cy - h * 0.06, w * 0.04, h * 0.06, "#ff7b24");
    p(cx - w * 0.005, cy - h * (0.09 + flick * 0.005), w * 0.02, h * 0.05, "#ffd166");
    for (var f = 0; f < 8; f++) {
      var fy2 = cy - h * 0.08 - ((f * 9 + frame * 1.6) % (h * 0.3));
      var fx2 = cx + Math.sin((frame + f * 5) * 0.2) * w * 0.02 + (f - 4) * 2;
      p(fx2, fy2, 1.5, 1.5, f % 2 ? "#f5c742" : "#ff9914");
    }
    // amigos em volta
    [[0.4, "#c83e3e", "#2d4691"], [0.6, "#3a86c8", "#3a3a3a"], [0.68, "#f5c742", "#2d4691"]].forEach(function (pl, i) {
      var bob = (Math.floor(fi / 4) + i) % 2;
      p(w * pl[0], h * 0.5 - bob, w * 0.03, h * 0.055, "#d69d72");
      p(w * pl[0], h * 0.555 - bob, w * 0.03, h * 0.07, pl[1]);
      p(w * pl[0], h * 0.625, w * 0.03, h * 0.055, pl[2]);
    });
    // vaga-lumes
    for (var v = 0; v < 12; v++) {
      var vx = (v * 41 + Math.sin((frame + v * 7) * 0.08) * 6) % w;
      var vy = h * 0.35 + ((v * 23 + Math.cos((frame + v) * 0.1) * 4) % (h * 0.3));
      if ((fi + v * 3) % 12 < 9) p(vx, vy, 1.5, 1.5, "#f6f0a6");
    }
  }

  // Vitrine do painel ciano: os estilos marcados, flutuando.
  function drawSpotlight(canvas, ids, frame) {
    var ctx = ctxOf(canvas);
    if (!ctx) return;
    frame = frame || 0;
    var w = canvas.width, h = canvas.height;
    px(ctx, 0, 0, w, h, "#050811");
    px(ctx, w * 0.2, h * 0.08, w * 0.6, h * 0.84, "#0c233a");
    px(ctx, w * 0.3, h * 0.02, w * 0.4, h * 0.96, "#0f2b46");
    for (var s = 0; s < 16; s++) px(ctx, (s * 37 + frame) % w, (s * 19) % h, 1, 1, s % 2 ? "#38bdf8" : "#bceeff");
    // pedestal
    px(ctx, w * 0.1, h * 0.82, w * 0.8, h * 0.06, "#1d3550");
    px(ctx, w * 0.1, h * 0.82, w * 0.8, 1, "#38bdf8");

    var list = (ids || []).filter(function (id) { return SPRITES[id]; });
    if (!list.length) {
      // bloco com interrogação: nada marcado ainda
      var bx = Math.floor(w / 2 - 12), by = Math.floor(h * 0.82 - 26 + (Math.floor(frame / 5) % 2));
      px(ctx, bx, by, 24, 24, "#3a2a1a");
      px(ctx, bx + 2, by + 2, 20, 20, "#9c6b3c");
      [[9, 6, 6, 2], [14, 8, 2, 4], [11, 12, 3, 2], [11, 14, 2, 2], [11, 17, 2, 2]].forEach(function (r) {
        px(ctx, bx + r[0], by + r[1], r[2], r[3], "#f5c742");
      });
      return;
    }
    // escala 2 só se todas as fileiras couberem acima do pedestal
    var fits = function (sc) {
      var pr = Math.max(1, Math.floor((w * 0.86) / (16 * sc + 4)));
      return Math.ceil(list.length / pr) * (16 * sc + 3) <= h * 0.82;
    };
    var scale = fits(2) ? 2 : 1;
    var size = 16 * scale;
    var perRow = Math.max(1, Math.floor((w * 0.86) / (size + 4)));
    var rows = Math.ceil(list.length / perRow);
    list.forEach(function (id, i) {
      var row = Math.floor(i / perRow);
      var inRow = Math.min(perRow, list.length - row * perRow);
      var col = i - row * perRow;
      var startX = (w - inRow * (size + 4) + 4) / 2;
      var baseY = h * 0.82 - (rows - row) * (size + 3);
      var bob = Math.round(Math.sin((frame + i * 6) * 0.18) * 1.5);
      drawSprite(ctx, SPRITES[id], Math.round(startX + col * (size + 4)), Math.round(baseY + bob), scale);
    });
  }

  // SVG de 16x16 em currentColor: contorno cheio, miolo mais claro.
  function spriteSvg(id) {
    var sprite = SPRITES[id];
    if (!sprite) return "";
    var parts = [];
    sprite.rows.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        var ch = row.charAt(x);
        if (ch === ".") continue;
        parts.push('<rect x="' + x + '" y="' + y + '" width="1" height="1"' + (ch === "o" ? "" : ' opacity="0.55"') + "/>");
      }
    });
    return '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" shape-rendering="crispEdges">' + parts.join("") + "</svg>";
  }

  var api = {
    SPRITES: SPRITES,
    COVERS: COVERS,
    drawSprite: drawSprite,
    drawCover: drawCover,
    drawIcon: drawIcon,
    drawAvatar: drawAvatar,
    drawScene: drawScene,
    drawSpotlight: drawSpotlight,
    spriteSvg: spriteSvg
  };
  root.CraftPixel = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
