---
title: 'Questionário v2: visual das refs, estilos em múltipla escolha, hardware sem detecção'
type: feature
ticket: ''
created: '2026-12-16'
status: built
baseline_revision: 'aec8051be3eb8430361dc17d5b93d7c471dc22da'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
followup_review_recommended: false
context:
  - '{project-root}/_bmad-output/initiative-craft-das-ferias/prototype-plan-craft-das-ferias/prototype-plan-craft-das-ferias.md'
  - '{project-root}/refs/REFS.md'
  - '{project-root}/refs/html/code(2).html'
warnings: [oversized]
deferred: []
---

<intent-contract>

## Intent

**Problem:** O Gabriel testou a v1 do questionário (`site/`, commit 2d24f6e) e rejeitou três coisas:

1. O visual "não tem nada a ver com as refs": é um cartão escuro liso, e as refs têm cenas em pixel art, cards ilustrados, molduras, HUD, barra de abas creme e partículas douradas.
2. Os estilos em pares "isso ou aquilo" não bastam para fechar um modpack.
3. O hardware detectado pelo navegador sai errado: no Firefox, a placa vem como "ANGLE (AMD, Radeon R9 200 Series", genérica de propósito, e a RAM não vem.

**Approach:** Refazer a camada visual seguindo de perto `refs/html/code(2).html` e `refs/imagens/`; transformar os estilos numa grade de cards ilustrados de múltipla escolha, com duas caixas de texto sobre mods; remover toda a detecção de hardware. Manter a lógica de envio, o salvamento local, o Apps Script e os testes que ainda valem.

## Boundaries & Constraints

**Always:**

- **Seguir de perto o HTML de refs.** Ele foi gerado para o Gabriel e pode ser reaproveitado direto: CSS, componentes e a técnica de desenhar pixel art em `<canvas class="pixel-art">` por JS.
- **Elementos obrigatórios**, reconhecíveis lado a lado com a ref:
  - barra superior com o nome do projeto em fonte pixel;
  - título gigante em pixel (como "PIXEL REALM GALLERY");
  - painel com recorte de ameias, tipo castelo (como "Jogue o Deep Freeze");
  - cena em pixel art desenhada no canvas;
  - painel de personagem (HUD) com avatar, nível e barras coloridas;
  - barra de abas creme com ícones, para as etapas;
  - grade de cards ilustrados com etiqueta no canto (como "SANDBOX", "RPG AÇÃO");
  - painel de destaque com brilho ciano (como "A Capa do Golem de Neve");
  - faixa com partículas douradas e botão dourado (como a faixa do Marketplace);
  - títulos de seção com divisor de losango;
  - botões verdes 3D de bloco.
- **Etapas:** o questionário continua em etapas, uma por tela. Cada etapa tem a cara de uma seção da ref. A barra de abas creme mostra as etapas (Quem é, Estilo, Mods, Ritmo, Hardware, Enviar), e o HUD mostra o nick e o progresso como barras e nível.
- **Estilos:** cards ilustrados de múltipla escolha, cada um com a sua pixel art no canvas. Marcar ou desmarcar com clique ou toque. A seleção fica visível (borda verde com brilho e um selo de marcado).
- **Hardware:** só caixas de texto e escolhas, com placeholder de exemplo ("Ex.: RTX 3060 Ti", "Ex.: Ryzen 5 3600") e instruções de onde achar para Windows, Mac e Linux.
- **Linguagem:** português do Brasil, simples, para quem não entende de modpack.
- **Comportamento da v1 que continua valendo:** funciona em 360 px e no desktop; abre por `file://` e por HTTP; progresso salvo no `localStorage`; URL do endpoint só em `site/config.js`; envio `no-cors` `text/plain`; cópia local e download `.json`; proteção contra fórmula no `Code.gs`.
- **Chave nova de storage** (ex.: `craft-das-ferias:v2`), para que o estado salvo da v1, com o hardware detectado errado, não volte.

**Never:**

- Detecção de hardware pelo navegador, em qualquer forma: nada de WebGL, `deviceMemory`, `hardwareConcurrency` ou leitura do userAgent para preencher respostas. O `userAgent` bruto no payload pode ficar.
- Pares "isso ou aquilo" nos estilos.
- Conteúdo de loja (preços, moedas, cupom, compra, trailers) e imagens oficiais do Minecraft. A *forma* dessas seções deve ser usada.
- npm, pip, framework, bundler ou JS de CDN; nada de publicação, deploy, remoto ou push.
- Não mexer em `refs/` nem em `_bmad*/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Vários estilos | marca magia, exploração e terror | payload `estilos` = os três rótulos | — |
| Nenhum estilo | tenta avançar sem marcar nada | fica na tela com mensagem curta, porque pelo menos 1 é obrigatório | Sem `alert()` |
| Desmarcar | marca e desmarca o mesmo card | ele sai da lista | — |
| Estado da v1 | `localStorage` com a chave da v1 | começa limpo pela chave v2; nada de hardware antigo aparece | — |
| Hardware em branco | a pessoa não sabe a placa | segue (opcional), e a planilha recebe vazio | — |
| Envio / sem endpoint / falha de rede / JSON corrompido | como na v1 | como na v1 | como na v1 |

</intent-contract>

## Code Map

- `refs/html/code(2).html` -- **fonte principal do visual.** Ler inteiro. Copiar o `:root`, as fontes, `.btn-mc-green`, a pílula creme, a barra de abas creme, o painel com ameias do hero, o HUD (`hud-buff-slot` e as barras de vida, mana e estamina), os cards de jogo com etiqueta e cantos, o painel com brilho ciano, a faixa dourada com partículas, `.section-title-pixel` com o divisor, e as funções JS que desenham pixel art no canvas. Adaptar os textos ao questionário.
- `refs/imagens/*.png` -- conferir o clima: o topo do site oficial, os cards de jogos, a faixa do marketplace e a galeria creme.
- `site/core.js` -- manter a validação, o salvamento, `buildPayload`, `submitAnswers` e `filenameFor`. Remover `cleanGpuName`, `ramOption`, `osOption`, `parseHardware`, `detected`, `prefilled` e `guessUntouched`. Trocar a chave de storage.
- `site/hardware.js` -- apagar o arquivo e a tag `<script>` dele.
- `site/questions.js` -- reescrever os blocos e acrescentar um campo `step` por tela, que liga a tela a uma aba.
  - **Quem é:** nick; conta original; vai jogar mesmo.
  - **Estilo:**
    - cards de múltipla escolha, pelo menos 1: aventura, exploração, magia, tecnologia e máquinas, construção e decoração, chefões e RPG, sobrevivência difícil, fazenda e culinária, novas dimensões, criaturas novas, armas e combate, transporte, terror;
    - dificuldade;
    - adora e detesta.
  - **Mods:** "que tipo de modpack você quer?" e "já viu algum mod que acha interessante? Qual?", texto livre e opcional; já jogou modpack, e quais.
  - **Ritmo:** horas; dias; horários.
  - **Hardware:** desktop ou notebook; processador; placa de vídeo; RAM em faixas; SSD ou HD; sistema; internet. Remover a tela `no_pc_do_jogo`.
  - **Recado.**
- `site/app.js` -- tirar a pré-detecção e as notas "detectamos isto"; render dos cards de múltipla escolha; barra de abas e HUD ligados a `step` e ao progresso.
- `site/styles.css`, `site/index.html` -- refazer conforme a ref.
- `site/apps-script/Code.gs` -- tirar as colunas `detectado_*` e `chute_nao_conferido`; o resto fica.
- `site/tests/core.test.js` -- tirar os testes de detecção e de chute; acrescentar as linhas novas da matriz.
- `site/README.md` -- atualizar o que mudou.

## Tasks & Acceptance

**Execution:**

- [x] `site/hardware.js`, `site/core.js` -- remover a detecção e trocar a chave de storage -- decisão do Gabriel: o navegador mente sobre o hardware.
- [x] `site/questions.js` -- blocos novos, `step` por tela, estilos em `multi` com 13 opções, cada uma com um id de ilustração.
- [x] `site/app.js` -- render dos cards de múltipla escolha com canvas de pixel art, barra de abas, HUD e etapas no visual da ref.
- [x] `site/styles.css`, `site/index.html` -- visual da ref, reaproveitando o CSS dela.
- [x] `site/apps-script/Code.gs`, `site/README.md` -- ajustes.
- [x] `site/tests/core.test.js` -- um teste por linha da matriz.

**Acceptance Criteria:**

- Given as capturas da abertura e da etapa de estilos a 1280 px, postas ao lado da captura de `refs/html/code(2).html`, when alguém compara, then reconhece a mesma família visual: título pixel gigante, cena em pixel art, painel com ameias, barra de abas creme, HUD, cards ilustrados com etiqueta e partículas douradas.
- Given 360 px, when a pessoa percorre todas as etapas, then nada transborda e os cards de estilo ficam em 2 colunas, tocáveis.
- Given a etapa de hardware, when a pessoa abre no Firefox ou no Chrome, then nenhum campo vem preenchido sozinho e cada campo de texto mostra um exemplo no placeholder.
- Given o fim, when a pessoa revisa, then vê todos os estilos marcados e as respostas de texto, e pode editar.

## Implementation Notes

- **Telas por etapa:** "uma etapa por tela" foi lido como uma etapa por aba. Cada aba tem 1 ou 2
  telas (`step` liga a tela à aba): Quem é (1), Estilo (cards; depois dificuldade, adora e
  detesta), Mods (1), Ritmo (1), Hardware (PC; depois memória, disco e internet), Enviar
  (recado; depois a revisão). Várias perguntas numa tela usam o tipo `group` (era `hardware`),
  com `showIf` também por campo (`quais_modpacks`).
- **Novo arquivo `site/pixelart.js`:** sprites 16×16 em texto (13 estilos, avatar, ícones das
  abas), capas 32×32 dos cards, cenas grandes (vila, caverna, portal) e a vitrine do painel
  ciano. Fica fora do `app.js` para os testes do Node conferirem que todo estilo tem ilustração.
- **Lógica nova no `core.js`:** `toggleMulti` (marcar/desmarcar, testável), `progressStats`
  (nível e barras do HUD, até onde a barra de abas deixa pular), `visibleFields`. `labelFor` põe
  listas na ordem das opções. Payload sem `detected` e `guessUntouched`; `version`
  `questionario-v2`; cópia local em `craft-das-ferias:v2:envios`.
- **Mapa etapa → seção da ref:** abertura = hero (título gigante, cena animada, notch, HUD,
  ameias, miniaturas, barra creme) + "Como funciona" em cards + faixa dourada; Quem é = painel
  com ameias sobre a cena; Estilo = título com losango, grade de cards, painel ciano; Mods =
  grimório; Hardware = inventário; Enviar e revisão = faixa dourada com partículas e botão
  dourado.
- **Movimento:** cenas e vitrine redesenhadas a cada 120 ms, partículas em CSS; com
  `prefers-reduced-motion` tudo para.
- **Fontes:** continuam vindo do Google Fonts (CSS, não JS); sem internet caem para monospace.

## Plan Change Log

## Review Triage Log

### 2026-12-16 — Review pass
- verdicts: 4 findings — high 0, medium 1, low 3, false 0, maybe-false 0
- findings:
  - `medium` `patch` vitrine do painel ciano corta a 1ª fileira com 9–10 estilos — conta confirmada (baseY ≈ -16); escala 2 só quando todas as fileiras cabem (b1a463d).
  - `low` `patch` REFS.md marcava a ref como inspiração e proibia a casca, contradizendo a decisão do Gabriel — REFS.md atualizado: a ref é a base do visual do questionário.
  - `low` `patch` dica "Mac de 2018 para cá é SSD" errada — trocada pelo caminho Sobre este Mac → Armazenamento (b1a463d).
  - `low` `patch` barra de abas não atualizava ao responder — `setAnswer` chama `updateTabs()` (b1a463d).

## Design Notes

**Ilustrações:** uma função pequena por estilo, que desenha 16×16 ou 32×32 pixels em canvas escalado com `image-rendering: pixelated`, no mesmo jeito da ref. Formas simples já bastam: espada, picareta, poção, engrenagem, tijolo, caveira de chefe, trigo, portal, criatura, trilho, fantasma. Nada de imagens externas.

**HUD:** avatar em pixel; "LVL" = etapa atual; barras = progresso geral, respostas obrigatórias feitas e etapa atual.

## Verification

**Commands:**

- `for f in site/*.js; do node --check "$f" || exit 1; done` -- expected: sem erro.
- `node --test site/tests/` -- expected: todos passam.
- `grep -nE "WEBGL|deviceMemory|hardwareConcurrency|parseHardware" site/*.js` -- expected: nenhuma linha.
- Capturas headless (`~/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell --no-sandbox --virtual-time-budget=5000`) a 1280×2000 e 360×780 da abertura e da etapa de estilos, comparadas com a captura da ref -- expected: os critérios visuais acima.

## Auto Run Result

Status: built

- **Resumo:** v2 do questionário no visual da ref (hero com cena em pixel art, painel com ameias, HUD, abas creme, cards ilustrados, painel ciano, faixa dourada), 13 estilos em múltipla escolha, etapa Mods com duas caixas de texto, hardware só por texto com exemplo, sem detecção; chave de storage v2.
- **Arquivos:** `site/index.html`, `site/styles.css`, `site/app.js`, `site/core.js`, `site/questions.js`, `site/pixelart.js` (novo), `site/hardware.js` (removido), `site/apps-script/Code.gs`, `site/README.md`, `site/tests/core.test.js`; `refs/REFS.md`.
- **Revisão:** 4 achados, 4 patches (1 medium, 3 low), 0 adiados, 0 rejeitados.
- **Follow-up review recommended:** false — nenhum high, só 1 medium corrigido.
- **Verificação:** `node --check` ok; `node --test site/tests/` 16/16; grep de detecção sem linhas; capturas 1280 e 360 px comparadas com a ref.
- **Riscos residuais:** Firefox não testado no headless; Apps Script real não implantado (`needs-verification`); quem já implantou o `Code.gs` da v1 precisa repor e usar aba nova.
