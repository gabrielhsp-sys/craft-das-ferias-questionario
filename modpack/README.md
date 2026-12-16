# Modpack — All the Mods 9 - No Frills (`1.20.1 Forge`, release `0.2`)

Esta pasta guarda apenas as configurações leves de override (`overrides/`) e o script empacotador (`build-bundle.mjs`). **Nenhum `.jar` de mod ou `.zip` grande entra no Git.**

## 1. Preparar a instância cliente (uma vez)

1. Baixe e instale o **All the Mods 9 - No Frills** (`0.2`, Minecraft `1.20.1`, Forge `47.4.0`) em uma instância limpa (ex.: via CurseForge App ou Prism Launcher) para obter a pasta completa com `mods/`, `config/`, `kubejs/` e `defaultconfigs/`.
2. Opcional: abra o jogo uma vez localmente para confirmar que todos os mods carregam sem erro.
3. Confira os overrides desta pasta:
   - `overrides/options.txt`: `renderDistance:8`, `simulationDistance:6`, `graphicsMode:0`, `particles:1`, `maxFps:60`, `lang:pt_br` — pensado para segurar ≥ 30 FPS no notebook piso (`i5-1235U`, 12 GB RAM, vídeo integrado).
   - `overrides/config/oculus.properties`: `enableShaders=false` para não ligar shaders por padrão.

## 2. Gerar o bundle `.zip` + `manifest.json`

Certifique-se de que as dependências do launcher já estão instaladas (`cd launcher && npm install`), e então rode da raiz do repositório:

```bash
node modpack/build-bundle.mjs \
  --source "/caminho/da/instancia/atm9-no-frills" \
  --pack-version 0.2.0 \
  --mc-version 1.20.1 \
  --forge-version 47.4.0 \
  --server-address "SEU_IP_OU_DOMINIO:25565"
```

Saída gerada em `modpack/out/` (fora do Git):
- `atm9nf-bundle-0.2.0.zip` — contém somente `mods/`, `config/`, `kubejs/`, `defaultconfigs/` + arquivos de `overrides/` (exclui `saves/`, `screenshots/`, `journeymap/`, `xaero/`).
- `manifest.json` — contém `packVersion`, `mcVersion`, `forgeVersion`, `serverAddress`, `azureClientId`, `bundleUrl`, `bundleSha256` e `bundleSize`.

## 3. Testar o launcher localmente antes de subir Release

Passe `--local-url` para gerar um `manifest.json` apontando para o `.zip` local via `file://`:

```bash
node modpack/build-bundle.mjs \
  --source "/caminho/da/instancia/atm9-no-frills" \
  --server-address "127.0.0.1:25565" \
  --local-url

cd launcher
CRAFT_MANIFEST_URL="file://$(realpath ../modpack/out/manifest.json)" npm start
```

## 4. Publicar no GitHub Releases (quando estiver pronto)

1. Crie uma Release (ex.: tag `pack-v0.2.0`) no repositório.
2. Faça upload dos dois arquivos de `modpack/out/`:
   - `atm9nf-bundle-0.2.0.zip`
   - `manifest.json`
3. Quando precisar atualizar mods ou configs no futuro, basta incrementar `--pack-version` (ex.: `0.2.1`), gerar o novo bundle e publicar a nova Release — o launcher de todos os amigos detecta o novo `bundleSha256`, substitui apenas `mods/`/`config/`/`kubejs/`/`defaultconfigs/` e preserva `saves/`, `journeymap/`, `xaero/`, `screenshots/` e `options.txt` personalizados.
4. Quando o **Azure Client ID** for aprovado pela Mojang, basta gerar/atualizar o `manifest.json` com `--azure-client-id "<SEU_CLIENT_ID>"` sem precisar recompilar o launcher.

## 5. Preparar o servidor (`Server-Files-0.2.zip`)

1. Baixe `Server-Files-0.2.zip` da página oficial do **All the Mods 9 - No Frills** no CurseForge.
2. Extraia no host contratado (recomendado: **8–10 GB de RAM**, região BR/SA, Java 17).
3. Ajuste `server.properties`:
   - `online-mode=false` (necessário para aceitar jogadores no modo Nick e originais juntos).
   - `difficulty=normal` ou `hard`, conforme combinado pelo grupo.
   - `view-distance=8` e `simulation-distance=6` para manter o TPS estável com 7–10 jogadores.
4. Opcional para skins no modo offline: adicione um mod server-side compatível com Forge `1.20.1` (como *SkinRestorer*) na pasta `mods/` do servidor.
