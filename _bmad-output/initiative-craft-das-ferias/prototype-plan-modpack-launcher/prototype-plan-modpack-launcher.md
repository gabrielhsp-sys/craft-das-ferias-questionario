---
title: "Craft das Férias: plano do Modpack v1 + Launcher v1"
template: prototype-plan
version: 1.3.0
status: final
created: "2026-12-16"
updated: "2026-12-16"
sources:
  - _bmad-output/initiative-craft-das-ferias/prototype-plan-craft-das-ferias/prototype-plan-craft-das-ferias.md
  - respostas da planilha (7 jogadores: zTheXSz, Otto, Falcucci, PG, BonazX, Danilo, Rapha)
  - páginas oficiais da ATMTeam no CurseForge (verificadas em 2026-12-16)
  - conversa com o Gabriel, 2026-12-16
---

# Craft das Férias: plano do Modpack v1 + Launcher v1

## Ask and goal

**O que construir:** entregar o pacote completo pronto para jogar (Partes 2 e 3 juntas):

1. **Modpack v1 fechado:** **All the Mods 9 - No Frills** (`1.20.1 Forge`, release `0.2`, 326 dependências, `Server-Files-0.2.zip`), escolhido por manter as quests completas, máquinas, magia, bosses e endgame do ATM9 rodando bem a partir de **4 GB** de RAM.
2. **Launcher próprio v1:** aplicativo simples onde o amigo abre, escolhe entrar com **conta Microsoft (original)** ou **só com o nick (offline)**, baixa/atualiza o modpack + configurações sozinho e clica em **Jogar**.
3. **Servidor pago:** host dimensionado para 7–10 jogadores em modo offline (`online-mode=false`), rodando `Server-Files-0.2.zip`.

**A pergunta que ele responde:** um amigo sem experiência em mods consegue baixar o launcher, entrar (original ou offline) e jogar o **ATM 9 - No Frills** no servidor em até 10 minutos sem pedir ajuda técnica, rodando a ≥ 30 FPS no notebook mais fraco?

**Critério de corte / mudança de rumo:**

- Se no teste real em grupo o notebook piso (`i5-1235U` + `12 GB`) não segurar **30 FPS** com render distance baixa/média e sem shaders, aplicar ajustes leves nas configs padrão (ou cortar mods cosméticos/pesados no servidor e cliente) antes de abrir para todos.

## Timebox

- Entregar **tudo pronto o mais rápido possível** (meta inicial: fechar empacotamento do ATM 9 - No Frills + Launcher v1 + Host até o fim de semana 19–20/12, priorizando a stack mais rápida e confiável de construir e empacotar).

## Where to build

Este repositório (`craft-das-ferias`):

- `modpack/` — manifesto/arquivos de override do **ATM 9 - No Frills**, configs padrão (`options.txt` sem shader, distância de render moderada, `servers.dat` pré-configurado) e lista de ajustes.
- `launcher/` — código e build do launcher próprio (em branch dedicada durante o desenvolvimento).

## Platform and technology

- **Modpack fechado:** **All the Mods 9 - No Frills** (`1.20.1`, `Forge`, `0.2` — página oficial confirma funcionamento a partir de 4 GB de RAM alocada).
- **Teto de cliente (piso real do grupo):**
  - `zTheXSz` (Allan): Notebook **Ubuntu (Linux)**, Intel i5-1235U (vídeo integrado), **12 GB RAM**, SSD → alocar **5–6 GB de RAM** (`-Xmx6G`), sem shaders habilitados por padrão.
  - `Falcucci`: Desktop Windows, Ryzen 5 4500, RX 7600, 16 GB, **HD** → pré-configurar JVM flags adequadas e evitar shaders/packs extras no cliente padrão.
- **Launcher (obrigatório Windows + Linux/Ubuntu):** suporte nativo para **Windows** (`.exe` / instalador ou portátil) e **Linux Ubuntu** (`.AppImage` / binário). Precisa suportar autenticação Microsoft (original) + entrada offline sem senha, instalar Java + Forge `1.20.1` automaticamente, baixar/sincronizar o **ATM 9 - No Frills** + overrides, aplicar `-Xmx` seguro pela RAM da máquina (5–6 GB em 12 GB; 6–8 GB em 16 GB+) e abrir o jogo direto com o IP do servidor já salvo.

## Options to compare

*(Modpack já decidido: **All the Mods 9 - No Frills** venceu frente a ATM 10 [498 deps], ATM 9 [434 deps], ATM 10 Lite [Vanilla+], Skyblock e ATM 8/11.)*

As opções de stack e distribuição do **Launcher v1** ficam para a etapa de arquitetura (`bmad-agent-architect`).

## Look and feel

- Launcher no mesmo visual escuro + pixel art + verde/dourado do [site do questionário](../../../site/index.html): janela simples com campo de nick (ou botão "Entrar com Microsoft"), botão grande verde **JOGAR**, barra de progresso de download/atualização e seletor automático de RAM.
- Servidor já pré-cadastrado na lista de multiplayer dentro do cliente.

## Validation

- **Teste de desempenho do Modpack v1:** rodar no notebook `i5-1235U` (12 GB RAM, 6 GB alocados) conectado ao servidor e confirmar **≥ 30 FPS** sem travadas ao gerar chunks, e testar tempo de abertura no **HD**.
- **Teste ponta a ponta do Launcher v1:** testar em 1 máquina com **conta original** e 1 máquina **offline** entrando no servidor pago apenas abrindo o launcher e clicando em Jogar.

## Decisions

- **Escopo fechado com a amostra atual (7 jogadores):** estilo unificado em **RPG/Bosses + Magia + Máquinas + Novas dimensões + Quests**, dificuldade média–difícil.
- **Base pronta fechada:** **All the Mods 9 - No Frills** (`1.20.1 Forge`, release `0.2`), escolhido por entregar quests completas, máquinas, magia, bosses e endgame rodando a partir de 4 GB de RAM.
- **Launcher multiplataforma (Windows + Linux/Ubuntu):** `zTheXSz` (Allan) joga no Ubuntu, então o launcher precisa gerar executável/pacote pronto para **Windows** e **Linux**.
- **Entrega unificada ("tudo pronto"):** não usar `.zip` + launcher de terceiro para a turma; o Launcher próprio v1 sai junto com o Modpack v1, o mais rápido possível.
- **Original + Offline no servidor e no launcher:** confirmado pelas respostas (`Otto`, `PG` originais; `zTheXSz`, `Falcucci` offline).

## Build

Este documento cobre a fase de definição da Parte 2 (Modpack v1) e Parte 3 (Launcher v1). Próximos passos:

1. **Arquitetura do Launcher + empacotamento do ATM9-NF (`bmad-agent-architect`):** definir a stack mais rápida para **Windows + Linux**, fluxo de autenticação Microsoft + offline, download/cache do ATM9-NF + configs padrão e auto-detecção segura de RAM (5–6 GB em 12 GB).
2. **Construção e validação (`bmad-build` / `bmad-agent-dev`):** implementar em `launcher/` e `modpack/`, testar em conta original e offline (Windows e Ubuntu), e validar ≥ 30 FPS no piso (`i5-1235U` + `12 GB`).

## Open questions

- Qual plataforma de servidor pago contratar (precisa suportar 7–10 jogadores com ATM 9 - No Frills 1.20.1 Forge — geralmente 8–10 GB de RAM no servidor) e em qual região (BR/SA para ping baixo)?
