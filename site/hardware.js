/*
 * Leitura crua do que o navegador entrega sobre o aparelho.
 * Todo o código específico de navegador fica aqui. Cada leitura devolve
 * o valor ou null, e nada aqui lança erro.
 *
 * readRaw(env) recebe { navigator, document } (por padrão, os do window);
 * os testes passam objetos simulados.
 */
(function (root) {
  var GL_RENDERER = 0x1f01;
  var UNMASKED_RENDERER_WEBGL = 0x9246;

  function safe(fn) {
    try {
      var v = fn();
      return v === undefined ? null : v;
    } catch (e) {
      return null;
    }
  }

  // Nomes que o navegador devolve quando esconde a placa de vídeo.
  function isGenericRenderer(name) {
    return !name || /^(webkit webgl|mozilla|webkit|generic renderer)$/i.test(String(name).trim());
  }

  function readGpu(doc) {
    if (!doc || typeof doc.createElement !== "function") return null;
    var canvas = doc.createElement("canvas");
    if (!canvas || typeof canvas.getContext !== "function") return null;
    var gl = safe(function () { return canvas.getContext("webgl"); }) ||
      safe(function () { return canvas.getContext("experimental-webgl"); });
    if (!gl || typeof gl.getParameter !== "function") return null;

    // Firefox já entrega o nome em RENDERER; ler dele primeiro evita o aviso
    // de extensão obsoleta. Chrome devolve "WebKit WebGL" e aí vamos à extensão.
    var name = safe(function () { return gl.getParameter(gl.RENDERER || GL_RENDERER); });
    if (isGenericRenderer(name)) {
      var ext = safe(function () { return gl.getExtension("WEBGL_debug_renderer_info"); });
      name = ext
        ? safe(function () { return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL || UNMASKED_RENDERER_WEBGL); })
        : null;
    }
    safe(function () {
      var lose = gl.getExtension("WEBGL_lose_context");
      if (lose) lose.loseContext();
    });
    if (isGenericRenderer(name) || typeof name !== "string") return null;
    return name;
  }

  function readRaw(env) {
    env = env || (typeof window !== "undefined" ? window : {});
    var nav = safe(function () { return env.navigator; }) || {};
    var uaData = safe(function () { return nav.userAgentData; }) || null;

    var cores = safe(function () { return nav.hardwareConcurrency; });
    var memory = safe(function () { return nav.deviceMemory; });

    return {
      gpuRenderer: safe(function () { return readGpu(env.document); }),
      cores: typeof cores === "number" && cores > 0 ? cores : null,
      deviceMemory: typeof memory === "number" && memory > 0 ? memory : null,
      platform: safe(function () { return uaData && uaData.platform ? String(uaData.platform) : null; }),
      mobile: safe(function () { return uaData && typeof uaData.mobile === "boolean" ? uaData.mobile : null; }),
      userAgent: safe(function () { return nav.userAgent ? String(nav.userAgent) : null; })
    };
  }

  var api = { readRaw: readRaw, readGpu: readGpu };
  root.CraftHardware = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
