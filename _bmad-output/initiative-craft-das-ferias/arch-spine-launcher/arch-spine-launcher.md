---
title: "Craft das Férias: arquitetura do Launcher v1 + distribuição ATM9-NF"
template: arch-spine
version: 1.0.0
status: final
created: "2026-12-16"
updated: "2026-12-16"
sources:
  - _bmad-output/initiative-craft-das-ferias/prototype-plan-craft-das-ferias/prototype-plan-craft-das-ferias.md
  - _bmad-output/initiative-craft-das-ferias/prototype-plan-modpack-launcher/prototype-plan-modpack-launcher.md
  - site/ (visual reutilizado: styles.css e pixelart.js)
---

# Craft das Férias: arquitetura do Launcher v1 + distribuição ATM9-NF

## Table of Contents

- [Context and inherited invariants](#context-and-inherited-invariants)
- [Design paradigm and boundaries](#design-paradigm-and-boundaries)
- [Invariants and decisions](#invariants-and-decisions)
- [Consistency conventions](#consistency-conventions)
- [Stack](#stack)
- [Structural seed and operations](#structural-seed-and-operations)
- [Explicitly deferred decisions](#explicitly-deferred-decisions)

## Context and inherited invariants

- **Driving plan:** [prototype-plan-modpack-launcher.md](../prototype-plan-modpack-launcher/prototype-plan-modpack-launcher.md) (derivado de [prototype-plan-craft-das-ferias.md](../prototype-plan-craft-das-ferias/prototype-plan-craft-das-ferias.md)).
- **Metas vinculantes:**
  - Todos entram até 10 min do link recebido sem chamar o Gabriel.
  - Notebook piso (`zTheXSz`/Allan, Ubuntu, i5-1235U integrado, **12 GB RAM**) roda o **All the Mods 9 - No Frills** (`1.20.1 Forge`, `0.2`) a **≥ 30 FPS** com **5–6 GB** alocados e sem shaders padrão.
  - Suporte obrigatório a **Windows** (`.exe`) e **Linux Ubuntu** (`.AppImage`), para contas **Microsoft** e **offline**.

## Design paradigm and boundaries

Aplicação desktop **Electron** (processo `main` Node.js + processo `renderer` estático isolado via `contextBridge`), sem backend próprio: o cliente consome apenas fontes oficiais (Mojang / Forge / Adoptium Temurin) e um **manifesto estático + pacote zipado do ATM9-NF** hospedado em GitHub Releases.

```mermaid
flowchart LR
  UI["Renderer (UI pixel art de site/)"] -->|IPC invoke/events| Main["Main Process (Node.js)"]
  Main -->|1. Auth| Auth["Modo Nick (offline) / msmc (Azure opcional)"]
  Main -->|2. Sync| Dist["GitHub Releases: manifest.json + atm9nf-bundle.zip"]
  Main -->|3. Runtime| Runtimes["Adoptium Java 17 + Mojang 1.20.1 + Forge 47.x"]
  Main -->|4. Spawn & Hide| MC["Processo Java (Minecraft Forge)"]
```

## Invariants and decisions

### AD-1 — Electron + MCLC + UI de `site/` (Windows + Ubuntu) `[ADOPTED]`
- **Binds:** `launcher/`
- **Prevents:** retrabalho de UI e falsos positivos do Windows Defender comuns em empacotadores Python (`PyInstaller`), mantendo entrega única para Windows e Ubuntu.
- **Rule:** usar Electron com UI estática reaproveitando paleta, fontes e `pixelart.js` de `site/`, comunicando com Node via `preload.js` (`contextIsolation: true`, `nodeIntegration: false`). Ao iniciar o processo Java do Minecraft, a janela do launcher oculta/minimiza (ou encerra se configurado) para liberar RAM no notebook de 12 GB.

### AD-2 — Modo Nick no Dia 1 + Auth Microsoft plugável sem rebuild `[ADOPTED]`
- **Binds:** `launcher/`, servidor pago
- **Prevents:** bloqueio do lançamento esperando aprovação do `Client ID` da Azure pela Mojang (`aka.ms/mce-reviewappid`), que leva semanas/meses.
- **Rule:** o servidor roda com `online-mode=false` e SkinRestorer (`2.11.1+`, comandos `/skin set mojang <nick>` e `/skin set web classic "<url>"`). O launcher oferece **Entrar com Nick** funcionando imediatamente e **Entrar com Microsoft** via `msmc` lendo `azureClientId` do manifesto remoto (criptografando tokens com `safeStorage` do SO quando disponível); enquanto `azureClientId` estiver vazio no manifesto, o botão Microsoft exibe aviso claro orientando a usar o nick.

### AD-3 — Distribuição do ATM9-NF por pacote único + manifesto `sha256` `[ADOPTED]`
- **Binds:** `modpack/`, `launcher/`
- **Prevents:** falhas da API do CurseForge com mods que bloqueiam download por terceiros e exposição de API key no cliente.
- **Rule:** a pasta pronta do cliente (`mods/`, `config/`, `defaultconfigs/`, `kubejs/`, `options.txt` leve, `servers.dat` pré-configurado) é versionada em um `atm9nf-bundle.zip` com hash `sha256` declarado num `manifest.json` público (GitHub Releases, com `minLauncherVersion` opcional para avisar sobre launcher desatualizado). O launcher baixa com retomada HTTP `Range` + timeout por inatividade (`60s`), só atualiza quando a versão/hash muda e **nunca** sobrescreve `saves/`, `screenshots/`, `journeymap/`, `xaero/`, `options.txt`, `config/voicechat/`, `config/jei/world/` ou `config/oculus.properties` existentes do jogador.

### AD-4 — Alocação automática e segura de Java 17 e RAM `[ADOPTED]`
- **Binds:** `launcher/`
- **Prevents:** crash por Java errado no PC do amigo ou travamento do Windows/Ubuntu por alocação excessiva de RAM.
- **Rule:** o launcher gerencia um runtime próprio de **Java 17 (Temurin JRE/JDK)** dentro da pasta de dados do app (sem depender do Java do sistema) e calcula `-Xmx` automático pela RAM total (`os.totalmem()`): ≤ 8 GB → `4096M`; 9–11,5 GB (iGPU) → `5120M` (teto seguro `5632M`); 12 GB → `5632M` (teto seguro `6144M`); 16 GB → `7168M` (teto seguro `9216M`); ≥ 24 GB → `8192M`, com opção discreta de ajuste avançado e captura de sinal OOM (`SIGKILL`/`137`).

## Consistency conventions

| Concern | Convention |
|---|---|
| Pasta de dados no usuário | Windows: `%APPDATA%\craft-das-ferias-launcher\`; Linux: `~/.local/share/craft-das-ferias-launcher/` (via `app.getPath('userData')`) |
| Instância do jogo | `<userData>/instance/` (contém `mods/`, `config/`, `versions/`, `libraries/`, `assets/`, `runtime/java17/`) |
| Manifesto remoto | JSON com `{ packVersion, mcVersion, forgeVersion, serverAddress, azureClientId, bundleUrl, bundleSha256, bundleSize }` |
| Segurança IPC | `contextIsolation: true`, `sandbox: true` no renderer, sem `eval` e sem secrets embutidos |
| Logs | `<userData>/logs/launcher.log` + saída do Minecraft visível se o jogo fechar com código `!= 0` |

## Stack

| Name | Version | Role |
|---|---|---|
| Node.js | `22.x` (instalado: `v22.22.1`) | Runtime de desenvolvimento e scripts |
| Electron | `45.7.0` (verificado npm, dez/2026) | Shell desktop Windows + Linux |
| electron-builder | `26.18.0` (verificado npm, dez/2026) | Empacotamento `.exe` (NSIS/portátil) e `.AppImage` |
| minecraft-launcher-core (MCLC) / `@xmcl/installer` | atual estável (`^3.x` MCLC) | Download vanilla, launch Forge `1.20.1` e flags JVM |
| msmc | `5.0.5` (verificado npm, dez/2026) | Fluxo OAuth2 Microsoft opcional quando `azureClientId` estiver ativo |
| Java Runtime | Eclipse Temurin `17` (API Adoptium) | Runtime exigido pelo Forge `1.20.1` |

*(Nota: confirmar na hora do `npm install` se `minecraft-launcher-core` instala o Forge `1.20.1-47.x` limpo a partir do installer `.jar` no Windows e Linux, ou usar `@xmcl/installer` / `minecraft-java-core` para a etapa do Forge caso dê atrito — interface interna encapsulada em `launcher/src/minecraft.js`.)*

## Structural seed and operations

```text
craft-das-ferias/
├── site/                    # Questionário (já publicado)
├── modpack/
│   ├── overrides/           # options.txt (sem shader, render 8), servers.dat, ajustes ATM9-NF
│   ├── build-bundle.mjs     # Script para empacotar a instância testada + gerar manifest.json (sha256)
│   └── README.md            # Passo a passo para montar o Release do ATM9-NF 0.2 + Server-Files
└── launcher/
    ├── package.json
    ├── electron-builder.yml # Targets: Windows (nsis/portable) + Linux (AppImage)
    ├── src/
    │   ├── main.js          # Ciclo Electron, IPC, spawn do jogo
    │   ├── preload.js       # API segura exposta ao renderer
    │   ├── config.js        # URL do manifest.json remoto + fallback
    │   ├── java.js          # Download/verificação do Temurin Java 17
    │   ├── pack.js          # Download, verificação sha256 e extração preservando saves/
    │   ├── minecraft.js     # Instalação Forge 1.20.1, cálculo de RAM e launch
    │   ├── auth.js          # Nick offline + msmc opcional
    │   └── renderer/        # UI reutilizando visual de site/ (index.html, styles.css, pixelart.js, app.js)
    └── tests/               # Testes unitários de cálculo de RAM, manifesto e preservação de saves
```

## Explicitly deferred decisions

- **Auto-updater do próprio binário do Launcher:** na v1, se sair uma versão nova do launcher, manda o link do Release no grupo; apenas o **modpack/configs** atualizam sozinhos pelo `manifest.json`.
- **Aprovação do Azure Client ID:** processo administrativo externo feito pelo Gabriel; não trava o desenvolvimento nem o uso do launcher no dia 1.
- **macOS (`.dmg`):** ninguém do grupo usa Mac até agora; deferido.
