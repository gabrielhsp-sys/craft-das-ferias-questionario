---
title: 'Cenas fluidas no launcher, mods extras verificados (v0.2.2), teste de boot e checklist do host'
type: feature
ticket: ''
created: '2026-12-16'
status: in-progress
baseline_revision: '516b21230341255d689f2cf0652308042372ca71'
route: oneshot
route_source: pinned
risk: medium
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-craft-das-ferias/plan-launcher-atm9nf.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Palavras do Gabriel: "Tem que melhorar a fluidez nas telas de fundo. Pode colocar esses mods que vc falou, e pense em mais mods legais de se colocar, mods que tem no atm 9 e 10 completos que convem voltar, teste a compatibilidade deles tbm. e deixe tudo bem redondinho, funcionando. Acho que vamos assinar essas host ai". Hoje a cena de fundo do launcher redesenha a cada 600 ms (~1,6 FPS, parece travada), o ATM9 No Frills não tem chat de voz, Carry On nem mods de FPS extras, e não existe roteiro para o host.

**Approach:** Trocar o `setInterval` da cena por um loop `requestAnimationFrame` limitado a ~30 FPS com tempo contínuo, pausado quando a janela está oculta, os ajustes estão abertos ou o jogo está abrindo/rodando. Fixar os mods extras do Modrinth (Forge 1.20.1) em `modpack/extras.json` com sha512; baixar e verificar com `modpack/extras.mjs`; juntar no bundle `0.2.2` via `build-bundle.mjs --extras`; separar os jars do servidor (sem os só-cliente); provar com boot real de servidor dedicado e de cliente; documentar o host no `modpack/README.md`.

</frozen-after-approval>

## Implementation Notes

Rota oneshot: o Gabriel já tinha aprovado as 4 partes no Antigravity (sessão cortada por cota) e pediu para continuar. Mantidas as metas juntas (cena + mods + boot + host) por pedido explícito dele.

Feito: cena em `requestAnimationFrame` (~30 FPS, pausa com janela oculta/ajustes/jogo abrindo ou rodando, respeita reduced-motion); `extras.json` com 21 mods travados (sha512 do Modrinth), `extras.mjs` (lock/fetch/server), `build-bundle.mjs --extras` (extra igual ao da origem entra uma vez; diferente é recusado); checklist do host no `modpack/README.md`.

Provado: 34/34 testes; bundle `0.2.2` gerado (345 jars, 21 extras); servidor dedicado Forge 47.4.0 com NF menos 21 só-cliente + 17 extras de servidor chegou a `Done (28.973s)` e parou limpo; nenhum ERROR vindo dos extras (os 15 ERROR são do próprio NF: Patchouli, Productive Bees, Farming for Blockheads, integrações opcionais); voz subiu na porta UDP 24454. O `voicechat-server.properties` avisa que `port=-1` com query ligado pode derrubar o servidor: README corrigido.

Incidente: o boot do cliente dentro do WSL (7 GB no total) com `-Xmx4608M` estourou a memória e derrubou o WSL. Boot do cliente com 0.2.2 fica `needs-verification`: fazer no Windows (Prism ou launcher Windows), nunca de novo no WSL com esse limite.

Fonte do pack: instância Prism no Windows (`.../PrismLauncher/instances/All the Mods 9 - No Frills/minecraft`, 325 jars, já com tombstone e skinrestorer). Lista do ATM10 completo lida da instância Prism do ATM10 (`mods/.index`).

## Verification

**Commands:**
- `node --test launcher/tests/*.test.js modpack/tests/*.test.js` -- expected: todos passam
- `node modpack/extras.mjs fetch` -- expected: todos os jars com sha512 OK
- boot real: servidor dedicado Forge 47.4.0 com NF (sem só-cliente) + extras chega a `Done (`; cliente com bundle 0.2.2 chega ao menu sem crash
