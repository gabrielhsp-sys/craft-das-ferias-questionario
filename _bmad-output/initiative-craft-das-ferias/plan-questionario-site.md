---
title: 'Site do questionário de escopo do Craft das Férias'
type: feature
ticket: ''
created: '2026-12-16'
status: built
baseline_revision: '3175044b09cb09c0246f601a4aa8e7cb8a031667'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
followup_review_recommended: true
context:
  - '{project-root}/_bmad-output/initiative-craft-das-ferias/prototype-plan-craft-das-ferias/prototype-plan-craft-das-ferias.md'
  - '{project-root}/refs/REFS.md'
warnings: [oversized]
deferred: []
---

<intent-contract>

## Intent

**Problem:** O Gabriel precisa enviar até sexta (18/12/2026) um questionário para cerca de 10 amigos, que cubra do estilo de modpack ao hardware de cada um. As respostas decidem o modpack e o tamanho do host pago.

**Approach:** Um site estático em `site/`, sem passo de build. É uma jornada de uma pergunta ou um bloco por tela, no clima das refs (escuro, pixel, botões de bloco). As respostas vão por POST para um Web App do Google Apps Script que grava numa planilha. Sem endpoint configurado ou com falha de rede, a resposta fica guardada no navegador e pode ser baixada em JSON.

## Boundaries & Constraints

**Always:**

- Português do Brasil, em linguagem para quem não entende de modpack: escolhas simples ("prefere aventura ou decoração?"), uma linha de explicação quando precisar, nada de jargão.
- Funcionar no celular e no PC.
- Abrir com duplo clique em `index.html` (`file://`) e também servido por HTTP.
- Guardar o progresso em `localStorage`, para que recarregar a página não perca nada.
- Hardware lido pelo navegador entra só como chute inicial editável, que a pessoa confirma ou corrige.
- A URL do endpoint fica num único lugar: `site/config.js`.

**Never:**

- Nada de npm, pip, framework, bundler ou CDN de JS. Só HTML, CSS e JS puros; as fontes do Google Fonts podem ficar.
- Nada de login, painel de administração, publicação, deploy, remoto ou push.
- Nenhum logo, marca ou imagem oficial do Minecraft. Nada de loja, preços, cupom ou trailers. Nada da casca menu no topo + banner + grade de cards.
- Não mexer em `refs/` nem em `_bmad*/`.
- O modpack e o launcher ficam fora: são partes 2 e 3 da iniciativa.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Envio normal | `ENDPOINT_URL` preenchida; todas as obrigatórias respondidas | POST com JSON (`text/plain`, `no-cors`); tela final "resposta enviada"; cópia local guardada | Nenhum erro esperado |
| Sem endpoint | `ENDPOINT_URL` vazia | Tela final diz que a resposta ficou salva neste navegador; botão "baixar minhas respostas (.json)" | Não tenta fazer fetch |
| Falha de rede | o fetch é rejeitado | Mensagem amigável; resposta guardada; botões "tentar de novo" e "baixar .json" | O erro não apaga as respostas |
| Obrigatória vazia | clicar em avançar sem responder | Fica na tela; destaca o campo com um texto curto | Sem `alert()` |
| Recarregar no meio | progresso salvo | Volta na mesma tela, com as respostas | JSON corrompido no storage → recomeça limpo |
| Navegador esconde a GPU | sem `WEBGL_debug_renderer_info` ou sem WebGL | Campo vazio, com dica de onde achar a placa de vídeo | Sem exceção no console |
| `deviceMemory` ausente (Firefox/Safari) | — | RAM sem chute; a pessoa escolhe a faixa | — |
| Responder de novo | o mesmo nick envia duas vezes | A planilha ganha mais uma linha com data e hora; o Gabriel usa a última | — |

</intent-contract>

## Code Map

- `refs/html/code(2).html` -- somente leitura. Copiar as variáveis de `:root` (paleta e famílias de fonte), o `<link>` do Google Fonts (Silkscreen, Press Start 2P, VT323, Inter) e o estilo `.btn-mc-green` (bordas claras e escuras dão o efeito de bloco 3D). O layout não se aproveita.
- `refs/imagens/*.png` -- somente leitura. Clima: títulos pixelados grandes, botão verde, fundo escuro com partículas douradas.
- `_bmad-output/initiative-craft-das-ferias/prototype-plan-craft-das-ferias/prototype-plan-craft-das-ferias.md` -- seções "Look and feel" (blocos de perguntas e linguagem) e "Build" (escopo).
- O repositório não tem código do produto; tudo em `site/` é novo.

## Tasks & Acceptance

**Execution:**

- [x] `site/questions.js` -- lista declarativa de telas: id, título, texto de ajuda, tipo (`choice`, `multi`, `text`, `scale`, `hardware`), opções e se é obrigatória. Cobre os blocos:
  - **quem é:** nick, conta original sim/não/não sei, vai jogar mesmo sim/talvez;
  - **estilo:** pares simples (aventura × decoração, explorar × construir, fácil × difícil, máquinas × magia, chefões × tranquilidade), mais "o que adora" e "o que detesta" em texto livre;
  - **experiência:** já jogou modpack, quais;
  - **ritmo:** horas por semana, dias e horários;
  - **hardware:** desktop ou notebook, CPU, placa de vídeo, RAM em faixas, SSD/HD/não sei, sistema operacional, internet;
  - **recado final** livre.

  Rationale: as perguntas mudam sem mexer na lógica.
- [x] `site/hardware.js` -- detecção pelo navegador: GPU via WebGL (`UNMASKED_RENDERER_WEBGL`), `hardwareConcurrency`, `deviceMemory` e sistema operacional (`userAgentData` ou `userAgent`). Devolve chutes ou `null`; nunca lança erro. Rationale: deixa isolado o código específico de cada navegador.
- [x] `site/app.js` -- motor da jornada: renderiza uma tela por vez a partir de `questions.js`; avançar e voltar; barra de progresso; validação das obrigatórias; salvar e restaurar no `localStorage`; preencher o hardware detectado (marcado "detectamos isto, confira"); tela de revisão; envio e caminho alternativo conforme a matriz; baixar o JSON. O payload inclui `submittedAt`, `version` e o `userAgent`.
- [x] `site/core.js` -- funções puras usadas por `app.js` e pelos testes, sem tocar no DOM. Precisa expor `validateScreen`, `loadProgress` (que recebe o storage), `saveProgress`, `buildPayload`, `submitAnswers` (que recebe `fetch` e a config e devolve `sent`, `saved-local` ou `failed`) e `parseHardware` (que recebe objetos de navegador simulados). Expor como `window.CraftCore` e também via `module.exports` quando existir. Rationale: dá para testar cada linha da matriz no Node, sem navegador.
- [x] `site/tests/core.test.js` -- testes `node:test` + `node:assert`, nativos do Node, sem instalar nada. Um teste por linha da matriz:
  - envio normal → `sent`, com o POST em `no-cors` e `text/plain`;
  - sem endpoint → `saved-local`, sem chamar `fetch`;
  - fetch rejeitado → `failed`, com as respostas ainda no storage;
  - obrigatória vazia → inválida, com a mensagem;
  - restaurar o progresso salvo, e JSON corrompido → estado limpo;
  - GPU ausente ou WebGL ausente → `null`, sem exceção;
  - `deviceMemory` ausente → RAM `null`;
  - dois envios do mesmo nick → dois payloads com `submittedAt` diferentes.
- [x] `site/config.js` -- `window.CRAFT_CONFIG = { ENDPOINT_URL: "" }`, com um comentário de uma linha.
- [x] `site/styles.css` -- paleta e fontes das refs, botão de bloco, partículas leves em CSS, foco visível, layout de uma coluna que funciona de 360 px a desktop, `prefers-reduced-motion`.
- [x] `site/index.html` -- casca mínima: tela de abertura com o nome do projeto e um convite curto, o contêiner da jornada e os scripts na ordem `config.js`, `questions.js`, `hardware.js`, `core.js`, `app.js`.
- [x] `site/apps-script/Code.gs` -- `doPost(e)`: lê `e.postData.contents`, cria o cabeçalho na primeira vez e grava uma linha por resposta na aba `Respostas`, com uma coluna por pergunta, data e hora, e o JSON bruto. Um `doGet` responde que está no ar.
- [x] `site/README.md` -- passo a passo curto: criar a planilha, Extensões → Apps Script, colar `Code.gs`, Implantar → App da Web (executar como você; acesso "Qualquer pessoa"), copiar a URL para `config.js`, testar, e as opções de hospedar. Hospedar fica com o Gabriel.

**Acceptance Criteria:**

- Given o site aberto num celular de 360 px, when a pessoa percorre todas as telas, then nada transborda na horizontal e cada tela mostra uma pergunta ou um bloco curto, com botão de avançar alcançável.
- Given um amigo que não conhece modpacks, when ele lê qualquer pergunta, then ela não usa termos como loader, Forge, Fabric, tech mod ou TPS sem uma explicação.
- Given o fim da jornada, when a pessoa chega na revisão, then vê todas as respostas e pode voltar e editar qualquer uma antes de enviar.
- Given a página, when ela é renderizada, then não aparece logo, marca, loja nem menu de navegação no topo.

## Implementation Notes

- Subagente implementou tudo em `site/`; extras além do plano: "quais modpacks" só aparece se já jogou; tela "está respondendo do PC em que vai jogar?" antes do hardware; dias e horários em duas telas; `site/tests/index.js` (shim de 1 linha porque `node --test <pasta>` não roda sem ele no Node 22).
- Rótulo do par "chefões × tranquilidade" ficou "Paz e sossego" para caber em 360 px; processador e placa de vídeo são opcionais.
- Observado na verificação (fora do revisor): o acento do "É" de FÉRIAS encostava em CRAFT; corrigido com `padding-top` em `.logo-line.is-small`.

## Plan Change Log

## Review Triage Log

### 2026-12-16 — Review pass
- verdicts: 7 findings — high 0, medium 3, low 4, false 0, maybe-false 0
- findings:
  - `medium` `patch` `cleanGpuName` estraga a string ANGLE do Firefox/Windows — confirmado pela leitura da regex; ", or similar" agora sai antes do ANGLE, com teste.
  - `medium` `patch` chute do navegador indistinguível de resposta conferida (RAM 16 GB vira 8) — `buildPayload` não enviava `prefilled`; adicionado `guessUntouched` → coluna `chute_nao_conferido`, com teste.
  - `medium` `patch` hardware detectado de outro aparelho ia como se fosse o PC do jogo — `detected.*` agora vazio salvo `no_pc_do_jogo === "sim"`, com teste.
  - `low` `patch` `firstPending` voltava para o nick com tudo respondido — agora devolve `review`.
  - `low` `patch` `refreshDetectNote` nunca reinseria a dica — agora insere no mesmo lugar do render.
  - `low` `patch` `enviado_em` e nomes de coluna escapavam de `cell_()` no Apps Script — passam por `cell_()`; mock confirmou apóstrofo em `=1+1` e `=evil`.
  - `low` `patch` ajuda de hardware só para Windows — uma linha para Mac e Linux em cada ajuda.

## Design Notes

**POST para o Apps Script sem CORS:** `fetch(url, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) })`. A resposta é opaca: considere enviado se o fetch não for rejeitado. Com `text/plain`, o navegador não faz preflight, e o Apps Script lê o corpo em `e.postData.contents`.

**Ordem das colunas na planilha:** a primeira resposta define as colunas. Uma chave nova depois vira coluna nova no fim, e nenhuma resposta se perde.

**Uma coisa por tela:** escolha única avança sozinha depois de um instante, e as outras usam o botão "avançar". Os pares de estilo são dois botões grandes lado a lado, mais "tanto faz".

## Verification

**Commands:**

- `for f in site/*.js; do node --check "$f" || exit 1; done` -- expected: sem erro de sintaxe.
- `node --test site/tests/` -- expected: todos os testes passam, um por linha da matriz.
- `node -e "global.window={};require('./site/questions.js');const q=window.CRAFT_QUESTIONS;if(!Array.isArray(q)||q.length<8)process.exit(1);console.log(q.length)"` -- expected: imprime o número de telas, 8 ou mais.
- `~/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell --no-sandbox --window-size=360,780 --screenshot=/tmp/q-mobile.png "file://$PWD/site/index.html"` -- expected: a captura mostra a tela de abertura sem transbordar.

**Manual checks (if no CLI):**

- Percorrer a jornada no navegador de ponta a ponta, sem endpoint: no fim, o JSON baixa com todas as respostas.

## Auto Run Result

Status: built

- **Resumo:** site estático do questionário em `site/` (19 telas, jornada uma tela por vez, hardware detectado como chute marcado, envio para Apps Script com cópia local e download .json).
- **Arquivos:** `site/index.html` (casca), `site/styles.css` (visual das refs), `site/config.js` (URL do endpoint), `site/questions.js` (telas), `site/hardware.js` (leitura do navegador), `site/core.js` (lógica pura), `site/app.js` (jornada), `site/apps-script/Code.gs` (planilha), `site/README.md` (passo a passo), `site/tests/` (12 testes).
- **Revisão:** 7 achados, 7 patches (3 medium, 4 low), 0 adiados, 0 rejeitados; mais 1 correção visual observada na verificação.
- **Follow-up review recommended:** true — 3 medium corrigidos; risco não verificado: envio real ao Google Apps Script (no-cors com redirecionamento) e detecção de GPU em navegador com placa real.
- **Verificação:** `node --check` ok; `node --test site/tests/` 12/12; contagem de telas 19; capturas headless 360 e 1280 px sem transbordo e sem colisão do acento; E2E headless do implementador (file:// e HTTP).
- **Riscos residuais:** Apps Script real não implantado (`needs-verification`); GPU real não testada; RAM do Chrome limitada a 8 GB (marcada como chute não conferido).
