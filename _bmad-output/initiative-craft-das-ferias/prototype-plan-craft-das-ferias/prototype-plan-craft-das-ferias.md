---
title: "Craft das Férias: plano de protótipo"
template: prototype-plan
version: 1.3.0
status: final
updated_note: "2026-12-16: decisões de visual, estilos e hardware depois do teste da v1"
created: "2026-12-16"
updated: "2026-12-16"
sources:
  - AGENTS.md
  - refs/html/code(2).html
  - refs/imagens/ (4 capturas de tela de 2026-12-16)
  - conversa com o Gabriel, 2026-12-16
---

# Craft das Férias: plano de protótipo

## Ask and goal

**O que construir:** um servidor de Minecraft com modpack próprio para o Gabriel jogar com os amigos nas férias (cerca de 10; o número exato sai do questionário), em três partes:

1. um site com questionário, do estilo de modpack ao hardware de cada um;
2. um modpack montado a partir das respostas;
3. um launcher próprio em que a pessoa só clica em jogar, com conta original ou offline.

**A pergunta que ele responde:** dá para fechar um modpack que o grupo quer jogar e que roda no PC mais fraco do grupo, com todo mundo entrando sem ajuda?

**Metas:**

| meta | sinal |
|---|---|
| Todos dentro | todos os que confirmarem entram no servidor até 31/12/2026 (estimativa: 10) |
| Sem travar | o PC mais fraco do grupo roda o modpack a 30 FPS ou mais, sem congelar, com todo mundo online |
| Entrar fácil | do link recebido até estar no jogo em até 10 min, sem chamar o Gabriel |

**O que faz largar ou mudar a ideia:** se menos de 6 pessoas responderem até sábado (19/12), ou se o PC mais fraco não chegar a 30 FPS nem com o modpack enxuto, o plano cai para Minecraft quase vanilla, só com mods de desempenho.

## Timebox

| quando | o que fica pronto |
|---|---|
| até sex 18/12 | questionário no ar e enviado para os amigos |
| sáb 19 e dom 20/12 | respostas juntadas; host pago contratado no tamanho do grupo; modpack v1 montado e testado no PC mais fraco |
| até 31/12 | launcher próprio |

Se o launcher atrasar, a primeira sessão usa um launcher pronto com o modpack importado, e o próprio substitui depois.

## Where to build

Este repositório (`craft-das-ferias`), numa branch de protótipo. [ASSUMPTION: pastas `site/`, `modpack/` e `launcher/` na raiz; a branch `prototipo-questionario` é para esta rodada.]

## Platform and technology

- **Questionário:** site próprio estático, com as respostas indo para uma planilha do Google (opção B, abaixo). Hospedagem do site em aberto: só com pedido do Gabriel na hora.
- **Modpack:** loader e versão do Minecraft saem das respostas; não decidir antes.
- **Launcher:** plano próprio depois do modpack v1, porque é a parte mais incerta.
- **Servidor:** host pago, contratado depois das respostas, no tamanho de quem confirmou que vai jogar.

## Options to compare

Como fazer o questionário e onde as respostas ficam:

| opção | o que mostra | custo até sexta |
|---|---|---|
| A. Formulário pronto (Tally ou Google Forms) | respostas chegando hoje, sem código | quase zero; não tem cara própria |
| B. Site próprio estático, respostas numa planilha do Google | questionário com cara do projeto, respostas numa planilha que o Gabriel já sabe usar | 1 a 2 dias; precisa hospedar |
| C. Site próprio na Cloudflare (Pages + banco) | mesma cara, dados no mesmo lugar do site e do futuro launcher | mais tempo; mais peças para configurar |

**Escolhida: B.** O critério era chegar a sexta com o questionário no ar e com cara própria. **Hardware:** sem detecção pelo navegador (ver Decisions); caixas de texto com exemplo e instruções.

## Look and feel

**Referências (inspiração, não cópia; ver [refs/REFS.md](../../../refs/REFS.md)):**

- [refs/html/code(2).html](../../../refs/html/code(2).html): página "PIXELCRAFT REALM", réplica feita no Gemini que mistura as capturas abaixo. É "meio que como o Gabriel quer o site".
- [refs/imagens/](../../../refs/imagens/): três capturas do site oficial do Minecraft (topo, cards de jogos, faixa do marketplace e trailers) e uma galeria de pixel art (Pinterest).

**O que pegar:**

- a paleta: fundo obsidiana `#131110`, cartões `#252525`, creme `#EBE8C6`, verde Minecraft `#3C8527`, dourado `#F5C742`;
- as fontes pixeladas (Silkscreen, Press Start 2P, VT323) para títulos e Inter para texto;
- os botões 3D de bloco (`.btn-mc-green`);
- os títulos grandes em pixel e o clima escuro com brilho.

**O que não trazer:**

- o logo e a marca do Minecraft;
- conteúdo de loja: preços, cupom, compra e trailers (a *forma* das seções das refs pode e deve ser usada).

O questionário segue as refs de perto (ver Decisions). [ASSUMPTION: continua em etapas, uma por tela, e cada etapa tem a cara de uma seção da ref: abertura como o hero com cena em pixel art, estilos como a grade de cards ilustrados, etapas na barra de abas creme, progresso no painel de personagem.]

O questionário funcionando vem antes do capricho visual, por causa do prazo de sexta.

**Linguagem das perguntas:** para quem não entende de modpack. Nada de jargão ("mods de tecnologia", "loader"); perguntas simples de escolher entre duas coisas, como "prefere aventura ou decoração?", com uma linha de explicação quando precisar. Perguntas "bestas" valem.

Blocos de perguntas:

- **Quem é:** nick no jogo; tem conta original (Microsoft) ou não; vai jogar mesmo ou ainda não sabe, para dimensionar o host.
- **Estilo:** múltipla escolha em cards (aventura, exploração, magia, tecnologia e máquinas, construção e decoração, chefões e RPG, sobrevivência difícil, fazenda e culinária, novas dimensões, criaturas novas, armas e combate, transporte, terror); dificuldade; o que adora e o que detesta.
- **Mods:** "que tipo de modpack você quer?" e "já viu algum mod que acha interessante? Qual?", em texto livre.
- **Experiência:** já jogou modpack? Quais?
- **Ritmo:** quantas horas por semana, em que dias e horários.
- **Hardware:** desktop ou notebook; CPU, placa de vídeo, RAM, SSD ou HD; sistema operacional; internet. Explicar onde achar cada informação.

## Validation

[ASSUMPTION: antes de enviar, o Gabriel responde o questionário no celular e no PC, e um amigo testa; no fim de semana, o modpack v1 roda no PC mais fraco com o servidor ligado.]

## Decisions

- **Conta offline aceita, sem login nenhum:** os jogadores são amigos de confiança.
- **Sem lista de permitidos (risco aceito):** o servidor fica aberto, e robôs que varrem IPs de Minecraft podem achar o servidor e destruir o mapa.
- **Corte por data:** questionário primeiro, porque o modpack depende das respostas, e o grupo não responde em um dia.
- **Questionário em site próprio com planilha do Google (B):** tem cara própria e cabe no prazo de sexta.
- **Host pago, contratado depois das respostas:** o tamanho do grupo ainda não é certo (10 é estimativa).
- **Visual segue as refs de perto (16/12, depois da primeira versão):** cenas em pixel art, cards ilustrados, molduras, painel de personagem (HUD), barra de abas creme, faixa de partículas douradas. A primeira versão pegou só cores e fontes, e o Gabriel achou que "não tem nada a ver com as refs". Para este site, isso vale mais que a regra autoral padrão de evitar a casca navbar + hero + cards.
- **Estilos em múltipla escolha:** marcar quantos quiser, em vez de pares "isso ou aquilo", porque fecha melhor o modpack. Mais duas caixas de texto: que tipo de modpack quer, e que mod já viu e quer acrescentar.
- **Sem detecção de hardware pelo navegador:** o Firefox devolve de propósito uma placa genérica ("or similar") e não informa a RAM, então o chute saía errado. Ficam só caixas de texto com exemplo ("Ex.: RTX 3060 Ti") e as instruções de onde achar.

## Build

Isto é um protótipo, para construir sem supervisão com `bmad-build-auto` quando o Gabriel concordar, parando o mínimo possível.

**Escopo desta rodada:** só o questionário (parte 1). O modpack é escolha e teste do Gabriel no fim de semana, e o launcher ganha plano próprio.

**Pode simular ou pular:** login, painel de administração (as respostas vão direto para uma planilha ou para a exportação do formulário) e qualquer coisa do launcher.

**Ponto de partida visual:** reaproveitar do HTML de refs as variáveis de cor, as fontes e os componentes de botão. O layout não se reaproveita.

**Revisão:** `quick`.

**Publicar o site** (hospedagem, remoto, deploy) só com pedido explícito do Gabriel na hora.

## Open questions

- Como os amigos recebem o modpack v1 antes do launcher próprio?
