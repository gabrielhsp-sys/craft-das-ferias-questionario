---
title: 'Launcher próprio v1 (Windows + Ubuntu) e empacotamento do ATM 9 - No Frills'
type: feature
ticket: ''
created: '2026-12-16'
status: built
baseline_revision: 'c91300e4212070625568cd49996b84271683323d'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-craft-das-ferias/prototype-plan-modpack-launcher/prototype-plan-modpack-launcher.md'
  - '{project-root}/_bmad-output/initiative-craft-das-ferias/arch-spine-launcher/arch-spine-launcher.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O grupo fechou o modpack **All the Mods 9 - No Frills (`1.20.1 Forge`, `0.2`)** com jogadores em **Windows** e **Ubuntu** (`zTheXSz`/Allan com 12 GB RAM e vídeo integrado), usando contas originais e offline, mas ainda não existe o launcher de 1 clique nem o empacotamento do modpack com configs seguras.

**Approach:** Construir o aplicativo desktop Electron em `launcher/` (Windows + Ubuntu, visual do `site/`) que baixa Java 17, Forge `1.20.1` e o bundle do ATM9-NF via `manifest.json` (`sha256`), calcula RAM segura e lança o jogo (modo Nick no dia 1 + Microsoft plugável), junto com os overrides e o script empacotador em `modpack/`.

**Success signal:** Os testes unitários de RAM, manifesto, preservação de `saves/`, auth e build de bundle passam, o app Electron abre em dev sem erros e `modpack/build-bundle.mjs` gera bundle + `manifest.json` válidos.

## Boundaries & Constraints

**Always:**
- Seguir [arch-spine-launcher.md](arch-spine-launcher/arch-spine-launcher.md) (`AD-1` a `AD-4`): `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` no renderer, sem secrets embutidos.
- Alocação de RAM segura: ≤ 8 GB total → `4096M`; 9–12 GB → `5632M` (teto `6144M`); ≥ 16 GB → `7168M` (com opção avançada respeitando `total - 4 GB` de folga no mínimo).
- Atualização de modpack via `sha256` **nunca** apaga ou sobrescreve `saves/`, `screenshots/`, `journeymap/`, `xaero/` ou `options.txt` já customizado pelo usuário (só aplica `options.txt` default na primeira instalação).
- Modo Nick (offline) funciona no dia 1 (UUID determinístico v3 `OfflinePlayer:<nick>`, validação de caracteres `[A-Za-z0-9_]{3,16}`); botão Microsoft usa `msmc` quando `azureClientId` vier preenchido no manifesto remoto.
- Suporte a Windows e Linux (caminhos com `path.join`, runtime Temurin correspondente à plataforma, `electron-builder.yml` com targets `nsis`/`portable` e `AppImage`).
- Usar o Node/npm nativo do Linux (`~/.local/bin/npm`), nunca o npm do Windows em `/mnt/c/`.

**Never:**
- Chamar API do CurseForge com API key embutida ou baixar 326 mods um por um.
- Incluir binários do ATM9-NF, `.jar` de mods ou builds (`dist/`, `node_modules/`) no Git.
- Publicar releases, fazer `git push` ou contratar host sem pedido explícito do Gabriel.
- Alterar `site/`, `refs/` ou `_bmad/`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Cálculo de RAM | `totalMem` = 8 GB, 12 GB, 16 GB, 32 GB | `4096M`, `5632M`, `7168M`, `8192M` respectivamente | RAM manual acima do teto seguro é limitada ao máximo permitido |
| Nick offline | `"zTheXSz"` vs `"ab"` ou `"a b!"` | Nick válido gera `{ name, uuid, access_token }` estável | Nick inválido rejeita com mensagem curta sem tentar lançar |
| Login Microsoft sem Client ID | `manifest.azureClientId` vazio | Botão Microsoft mostra aviso claro orientando a usar o modo Nick | Sem crash nem janela OAuth quebrada |
| Sync de modpack (update) | Novo `packVersion`/`bundleSha256`, já existem `saves/` e `journeymap/` | Substitui `mods/`, `config/`, `kubejs/`, `defaultconfigs/`; preserva `saves/`, `screenshots/`, `journeymap/` | Hash `sha256` divergente aborta extração e preserva instalação anterior |
| Sem rede / manifesto inválido | `MANIFEST_URL` offline ou JSON corrompido | Se já houver instância instalada, permite jogar offline com aviso | Se nunca instalou, exibe erro legível e botão tentar de novo |
| Crash do Minecraft | Processo Java encerra com código `!= 0` | Janela do launcher reaparece exibindo últimas linhas do log + caminho do `launcher.log` | Nunca falha silenciosamente |
| Build do bundle | Pasta de origem com `mods/`, `config/` e `overrides/` | `build-bundle.mjs` gera `.zip` + `manifest.json` com `bundleSha256` e `bundleSize` exatos | Origem inexistente sai com código `!= 0` e mensagem clara |

</frozen-after-approval>

## Code Map

- `site/styles.css`, `site/pixelart.js` -- fonte visual (paleta `#131110`, `#EBE8C6`, `#3C8527`, `#F5C742`, botões 3D, `drawScene`, `drawAvatar`) a reaproveitar sem modificar `site/`.
- `.gitignore` -- já ignora `node_modules/` e `dist/`; acrescentar `modpack/out/` e `launcher/out/` se necessário.
- `launcher/package.json`, `launcher/electron-builder.yml` -- novo projeto Electron + MCLC + `msmc` + empacotamento Win (`nsis`/`portable`) e Linux (`AppImage`).
- `launcher/src/core/` -- lógica pura testável em Node (`ram.js`, `auth.js`, `manifest.js`, `sync.js`, `servers.js`) sem dependência de Electron.
- `launcher/src/main.js`, `launcher/src/preload.js`, `launcher/src/java.js`, `launcher/src/minecraft.js`, `launcher/src/config.js` -- camada Electron/OS (IPC, Temurin Java 17, Forge `1.20.1`, ciclo de janela).
- `launcher/src/renderer/` -- UI pixel art (`index.html`, `styles.css`, `pixelart.js`, `app.js`).
- `launcher/tests/` -- testes `node --test` cobrindo toda a matriz de I/O.
- `modpack/overrides/options.txt`, `modpack/build-bundle.mjs`, `modpack/README.md` -- configs padrão leves do ATM9-NF, gerador de bundle + `manifest.json`, e guia de publicação do Release e `Server-Files-0.2.zip`.

## Tasks & Acceptance

**Execution:**
- [x] `launcher/package.json`, `launcher/electron-builder.yml`, `.gitignore` -- inicializar projeto Electron (`electron`, `minecraft-launcher-core`, `msmc`, `adm-zip`, `electron-builder`) e instalar via `~/.local/bin/npm` -- base multiplataforma Win/Linux (`AD-1`).
- [x] `launcher/src/core/ram.js`, `launcher/src/core/auth.js`, `launcher/src/core/manifest.js`, `launcher/src/core/sync.js` -- implementar regras puras: cálculo de RAM, validação e UUID offline, validação de manifesto + verificação `sha256` + extração preservando `saves/`/`journeymap/`/`screenshots/`/`options.txt` -- testáveis sem Electron (`AD-2`, `AD-3`, `AD-4`).
- [x] `launcher/src/config.js`, `launcher/src/java.js`, `launcher/src/minecraft.js` -- implementar detecção/download do Temurin Java 17 (API Adoptium Win/Linux), download do installer Forge `1.20.1` oficial, escrita de `servers.dat`/config e launch via MCLC (offline + Microsoft) -- runtime zero-setup (`AD-4`).
- [x] `launcher/src/main.js`, `launcher/src/preload.js` -- conectar IPC seguro (`contextIsolation: true`, `sandbox: true`), persistência de perfil/config em `userData`, eventos de progresso, ocultar janela ao jogar e reabrir com log se houver crash -- casca segura Electron (`AD-1`).
- [x] `launcher/src/renderer/index.html`, `launcher/src/renderer/styles.css`, `launcher/src/renderer/pixelart.js`, `launcher/src/renderer/app.js` -- construir tela única no visual do `site/` (avatar pelo nick, abas Nick/Microsoft, barra de progresso, botão verde JOGAR, painel discreto de RAM/log) -- experiência 1 clique.
- [x] `modpack/overrides/options.txt`, `modpack/build-bundle.mjs`, `modpack/README.md` -- criar config padrão leve (sem shader, render distance 8), script empacotador `.zip` + `manifest.json` (`sha256`) e guia de preparo do ATM9-NF `0.2` -- pipeline reproduzível do modpack (`AD-3`).
- [x] `launcher/tests/core.test.js`, `modpack/tests/bundle.test.js` -- cobrir todos os cenários da matriz de I/O com `node --test` -- garantia verificável antes do empacotamento.

**Acceptance Criteria:**
- Given o código em `launcher/` e `modpack/`, when `node --test launcher/tests/ modpack/tests/` roda, then todos os cenários da matriz passam sem tocar na rede externa.
- Given um diretório de teste de modpack + `modpack/overrides/`, when `node modpack/build-bundle.mjs` executa, then produz `.zip` + `manifest.json` cujo `bundleSha256` bate com o arquivo e cujo bundle é aceito pelo `sync.js` preservando `saves/` pré-existentes.
- Given a configuração `electron-builder.yml` e `package.json`, when todos os scripts JS passam por `node --check` e o app carrega o `preload.js`/renderer em modo smoke test, then não há erro de sintaxe, API insegura (`nodeIntegration`) ou dependência quebrada.

## Implementation Notes

- Construído em `launcher/` (Electron `45.8.0`, MCLC `3.18.2`, `msmc` `5.0.5`, `adm-zip` `0.6.1`, `electron-builder` `26.18.0`) e `modpack/` (`overrides/`, `build-bundle.mjs`, `README.md`).
- Revisão `quick` identificou 10 defeitos reais (todos corrigidos por patch), destacando extração/resolução de `arguments.jvm` (JPMS) do Forge `1.20.1` e invalidação de cache em `minecraft.js`, remoção da macro inválida `${target}` em `electron-builder.yml`, proteção case-insensitive em `sync.js` e tratamento de crash imediato/sinais (`code === null`).
- Verificado localmente: 24/24 testes (`node --test launcher/tests/*.test.js modpack/tests/*.test.js`), `node --check` e `CRAFT_SMOKE_TEST=1` do Electron (`ELECTRON_SMOKE_OK`). Boot real do ATM9-NF `0.2` com Java 17/Forge e empacotamento `build:win`/`build:linux` ficam como `needs-verification` até os arquivos reais do modpack serem empacotados.

## Plan Change Log

## Review Triage Log

### 2026-12-16 — Review pass 1 (`quick`)
- verdicts: 10 findings — high 4, medium 5, low 1, false 0, maybe-false 0
- findings:
  - `high` `patch` `launcher/src/minecraft.js:161-190` — confirmado em `MCLC/components/launcher.js:71-126` e `handler.js:314-472`: MCLC ignora `arguments.jvm` do Forge 1.20.1 (`BootstrapLauncher` JPMS) e faz cache de `<instanceDir>/forge/<mcVersion>/version.json` sem `forgeVersion`.
  - `high` `patch` `launcher/electron-builder.yml:19-25` — confirmado em `app-builder-lib/out/util/macroExpander.js:17-62`: `${target}` não é macro suportada e quebra `build:win`.
  - `high` `patch` `launcher/src/minecraft.js:157-159` — confirmado: `typeof code === 'number' ? code : 0` converte `code === null` (ex.: `SIGKILL`/OOM) em `0`, escondendo crash.
  - `high` `patch` `launcher/src/main.js:417-447` e `app.js:160, 339-341` — confirmado: saída imediata do processo filho causa race onde `activeChild`/`isRunning: true`/`hide()` rodam depois de `onClose`, e `renderState` limpa o banner de crash.
  - `medium` `patch` `launcher/src/main.js:281-308` — confirmado: `checkMicrosoftAvailability` roda antes de recarregar `currentManifest` e bloqueia modo offline com sessão salva.
  - `medium` `patch` `launcher/src/renderer/app.js:160, 279-283` e `main.js:178-180` — confirmado: `blur` do `nickInput` persiste nick inválido e `renderState` assíncrono apaga o erro de validação de `playBtn`.
  - `medium` `patch` `launcher/src/config.js:104-158` — confirmado: erro no stream de leitura não fecha `writer` antes de `fs.rmSync(tempPath)` (causa `EBUSY` no Windows).
  - `medium` `patch` `launcher/src/main.js:311, 332` — confirmado: condição de sync ignora `!alreadyInstalled` (se `mods/` for apagada com `.craft-state.json` intacto, pula sync).
  - `medium` `patch` `launcher/src/core/sync.js:33-46, 163-166, 235, 242` — confirmado: proteção de `saves/`/`options.txt` é case-sensitive (falha no Windows NTFS) e `normalizeEntryName` remove `/` inicial antes de `assertSafeRelativePath`.
  - `low` `patch` `launcher/src/main.js:221-228, 448-452` — confirmado: erros de string/objeto do `msmc` sem `.message` são descartados na mensagem de erro.

## Design Notes

- **Reuso visual:** copiar `site/pixelart.js` para `launcher/src/renderer/pixelart.js` (mantendo `site/` independente para o `git subtree split` do GitHub Pages).
- **Forge 1.20.1 no MCLC:** baixar o `forge-1.20.1-47.4.0-installer.jar` (ou versão declarada em `manifest.forgeVersion`) da URL oficial `maven.minecraftforge.net` para `<userData>/cache/` e passar em `opts.forge` no MCLC; MCLC processa o installer automaticamente na primeira execução.
- **UUID offline padrão Minecraft:** `MD5("OfflinePlayer:" + nick)` com bits de versão 3 (`& 0x0f | 0x30`) e variante RFC 4122, igual ao servidor Forge `online-mode=false`.
- **Fallback local para testes:** `launcher/src/config.js` lê `CRAFT_MANIFEST_URL` (env) ou `DEFAULT_MANIFEST_URL` e suporta URL `file://` para testar sincronização e launch localmente antes de subir o Release no GitHub.

## Verification

**Commands:**
- `PATH="$HOME/.local/bin:$PATH" node --test launcher/tests/ modpack/tests/` -- expected: todos os testes passam (`0` falhas).
- `for f in launcher/src/*.js launcher/src/core/*.js launcher/src/renderer/*.js modpack/*.mjs; do node --check "$f" || exit 1; done` -- expected: saída `0`.
- `PATH="$HOME/.local/bin:$PATH" node -e "require('./launcher/src/core/ram'); require('./launcher/src/core/auth'); require('./launcher/src/core/manifest'); require('./launcher/src/core/sync'); console.log('ok')"` -- expected: imprime `ok`.

**Manual checks (if no CLI):**
- Abrir o launcher em ambiente gráfico (`cd launcher && npm start`) no Windows/WSL com WSLg ou Ubuntu, testar troca Nick/Microsoft, slider de RAM e visualização de logs.
