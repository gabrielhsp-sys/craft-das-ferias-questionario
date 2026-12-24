# Modpack — All the Mods 9 - No Frills (`1.20.1 Forge`, custom `0.2.18`)

Esta pasta guarda apenas as configurações leves de override (`overrides/`), o datapack/quests customizados e o script empacotador (`build-bundle.mjs`). **Nenhum `.jar` de mod ou `.zip` grande entra no Git.**

## 1. Preparar a instância cliente (uma vez)

1. Baixe e instale o **All the Mods 9 - No Frills** (`0.2`, Minecraft `1.20.1`, Forge `47.4.0`) em uma instância limpa (ex.: via CurseForge App ou Prism Launcher) para obter a pasta completa com `mods/`, `config/`, `kubejs/` e `defaultconfigs/`.
2. Opcional: abra o jogo uma vez localmente para confirmar que todos os mods carregam sem erro.
3. Confira os overrides desta pasta:
   - `overrides/options.txt`: `renderDistance:8`, `simulationDistance:6`, `graphicsMode:1`, `particles:0`, `maxFps:120`, `lang:pt_br` — calibrado para segurar fluidez no notebook piso (`i5-1235U`, 12 GB RAM, vídeo integrado) e nos PCs dedicados do grupo.
   - `overrides/config/oculus.properties`: `enableShaders=false` para não ligar shaders por padrão (e preservado em atualizações futuras pelo launcher).
   - `overrides/config/farsight.json`: `maxRenderDistance: 12` (lido pelo Farsight 3.7 para manter chunks em cache sem estourar RAM).

## 1b. Mods extras (Modrinth / custom, versões travadas)

Por cima do ATM9 No Frills entram os **79 mods** de `extras.json` (**65** `side: both` para cliente + servidor, e **14** `side: client` só-cliente). Cada um tem versão, URL e `sha512` fixos; os `.jar` ficam em `modpack/cache/extras/` (fora do Git).

```bash
node modpack/extras.mjs fetch          # baixa e confere o sha512 de cada jar
node modpack/extras.mjs lock           # só para ATUALIZAR as versões (regrava extras.json; falha se pinVersion faltar)
node modpack/extras.mjs server --out modpack/out/server-extras   # 65 jars que vão para o servidor
```

`side: client` (14 jars: Dynamic FPS, Not Enough Animations, Oculus, Embeddium Extra, ObsidianUI, RyoamicLights, Entity Texture/Model Features, Model Gap Fix, Cubes Without Borders, Polytone, Iceberg, Prism, Legendary Tooltips) vai só no bundle dos jogadores; `side: both` (65 jars + `craftferias-fix-1.0.1.jar`, Simple Voice Chat, SkinRestorer, Pool Table, XyCraft Core/World/Machines, YUNG's, The Aether, Ice and Fire, Malum, Alex's Mobs, Mowzie's Mobs, BOMD, Relics, Theurgy, SFM, MFFS, SecurityCraft, Rechiseled, Camera, Emotecraft, Mighty Mail, etc.) vai no bundle e no servidor.

## 2. Gerar o bundle `.zip` + `manifest.json`

Certifique-se de que as dependências do launcher já estão instaladas (`cd launcher && npm install`), e então rode da raiz do repositório:

```bash
node modpack/build-bundle.mjs \
  --source "/caminho/da/instancia/atm9-no-frills" \
  --extras \
  --pack-version 0.2.18 \
  --mc-version 1.20.1 \
  --forge-version 47.4.0 \
  --min-launcher-version 0.2.17 \
  --server-address "ultra-08.bedhosting.com.br:9003"
```

Saída gerada em `modpack/out/` (fora do Git):
- `atm9nf-bundle-0.2.18.zip` — contém somente `mods/`, `config/`, `kubejs/`, `defaultconfigs/`, `packmenu/`, `resourcepacks/`, `shaderpacks/` + arquivos de `overrides/` (exclui `saves/`, `screenshots/`, `journeymap/`, `xaero/`).
- `manifest.json` — contém `packVersion`, `mcVersion`, `forgeVersion`, `minLauncherVersion`, `serverAddress`, `azureClientId`, `bundleUrl`, `bundleSha256` e `bundleSize`.

## 3. Testar o launcher localmente antes de subir Release

Passe `--local-url` para gerar um `manifest.json` apontando para o `.zip` local via `file://`:

```bash
node modpack/build-bundle.mjs \
  --source "/caminho/da/instancia/atm9-no-frills" \
  --extras \
  --pack-version 0.2.2 \
  --server-address "127.0.0.1:25565" \
  --local-url

cd launcher
npm start
```

## 4. Publicar no GitHub Releases (quando estiver pronto)

1. Crie uma Release (ex.: tag `pack-v0.2.4`) no repositório.
2. Faça upload dos dois arquivos de `modpack/out/`:
   - `atm9nf-bundle-0.2.4.zip`
   - `manifest.json`
3. Quando precisar atualizar mods ou configs no futuro, basta incrementar `--pack-version` (ex.: `0.2.1`), gerar o novo bundle e publicar a nova Release — o launcher de todos os amigos detecta o novo `bundleSha256`, substitui apenas `mods/`/`config/`/`kubejs/`/`defaultconfigs/` e preserva `saves/`, `journeymap/`, `xaero/`, `screenshots/` e `options.txt` personalizados.
4. Quando o **Azure Client ID** for aprovado pela Mojang, basta gerar/atualizar o `manifest.json` com `--azure-client-id "<SEU_CLIENT_ID>"` sem precisar recompilar o launcher.

## 5. Checklist do host (servidor pago)

**O que contratar**
- [ ] Plano com **8 GB de RAM no mínimo** (10 GB se passarem de 6 jogadores ao mesmo tempo), região **São Paulo/BR**, Java 17, disco SSD/NVMe.
- [ ] Painel que deixe: subir arquivos (gerenciador ou SFTP), editar `server.properties` e `user_jvm_args.txt`, e abrir **porta UDP** (chat de voz). Painel Pterodactyl (o mais comum) já libera TCP+UDP na porta do jogo.
- [ ] Backup automático diário (o mod Simple Backups do pack também salva dentro de `backups/`).

**Instalar**
1. [ ] Instalar **All the Mods 9 - No Frills 0.2** pelo instalador do painel ou subindo `Server-Files-0.2.zip` (página do pack no CurseForge). Forge `47.4.0`.
2. [ ] Rodar `node modpack/extras.mjs server --out modpack/out/server-extras` aqui e subir **todos** os jars dessa pasta para `mods/` do servidor (**65 jars** + `craftferias-fix-1.0.1.jar`: Simple Voice Chat, Carry On, YUNG's, Towns and Towers, SkinRestorer, Pool Table, XyCraft Core/World/Machines, Tempad, Easy Piglins, Cable Facades, Tesseract, Chunk Loaders, JEBr, Macaw's, Relics, Theurgy, Ars Additions, SFM, MFFS, Target Dummy, The Aether, Ice and Fire, Malum, Alex's Mobs, Mowzie's Mobs, BOMD, SecurityCraft, Rechiseled, Explorify, Structory etc.). Sem eles os jogadores com o bundle não entram (mods de conteúdo precisam estar dos dois lados).
3. [ ] Conferir que `mods/` do servidor tem `tombstone-1.20.1-8.9.4.jar` (vem no Server-Files 0.2) e copiar `modpack/overrides/config/ftbquests/` (capítulos extras) + `modpack/overrides/config/ftbessentials.snbt` + `modpack/out/craft_das_ferias_guia.zip` (gerado por `node modpack/build-datapack.mjs`) para `world/datapacks/` do servidor.
4. [ ] **Não** subir os 14 mods só-cliente (`side: client`: Oculus, Embeddium Extra, Dynamic FPS, Not Enough Animations, Entity Texture/Model Features, Polytone, etc.).

**Configurar** (`server.properties`)
- [ ] `online-mode=false` — aceita contas Nick e originais juntas (o SkinRestorer aplica skins via `/skin set mojang <nick>` ou `/skin set web classic "<url>"`).
- [ ] `view-distance=8`, `simulation-distance=6` — TPS estável com 7–10 jogadores.
- [ ] `difficulty=` o que o grupo combinar; `white-list=true` recomendado e adicionar apenas os nicks confiáveis do grupo com `/whitelist add <nick>` (lembrando que em `online-mode=false` a proteção é por acesso privado da turma + whitelist, sem autenticação por senha).
- [ ] `user_jvm_args.txt`: `-Xms4G -Xmx7G` num plano de 8 GB (deixe ~1 GB para o sistema), `-Xmx9G` num de 10–12 GB.

**Chat de voz** (`config/voicechat/voicechat-server.properties`, criado no primeiro boot)
- [ ] Melhor caminho: pedir/criar no painel uma **porta extra** (allocation) e pôr `port=<essa porta>`. Padrão do mod: `24454`.
- [ ] Se o host só dá uma porta: `enable-query=false` no `server.properties` **e** `port=-1` (usa a porta do jogo em UDP). O próprio mod avisa que `-1` com o query ligado pode derrubar o servidor.
- [ ] Teste: dois jogadores perto um do outro, tecla **V** abre o menu de voz; ícone de microfone sem X vermelho = conectado.

**Ligar e testar**
- [ ] Primeiro boot leva 3–6 min (gera o mundo com YUNG's e Towns and Towers — os mods de estrutura só valem em mundo novo).
- [ ] Log termina com `Done (...)! For help, type "help"`.
- [ ] Gerar o manifesto com o endereço: `node modpack/build-bundle.mjs --source ... --extras --pack-version 0.2.2 --server-address "IP:PORTA"` e publicar a Release (seção 4).
- [ ] Um jogador entra pelo launcher, outro pelo modo Nick; os dois se veem com skin e se ouvem.
