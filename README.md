# Questionário do Craft das Férias

Site estático, sem build: HTML, CSS e JS puros. Abre com duplo clique em `index.html` ou servido
por qualquer servidor HTTP. As respostas vão para uma planilha do Google por um App da Web do Apps
Script. Sem a URL configurada, cada resposta fica salva no navegador de quem respondeu e pode ser
baixada em `.json`.

| arquivo | o que é |
|---|---|
| `index.html` | casca: abertura e contêiner da jornada |
| `questions.js` | as perguntas; mudar pergunta é mexer só aqui |
| `config.js` | a URL do App da Web (único lugar) |
| `hardware.js` | o que o navegador diz sobre o PC (chute que a pessoa confere) |
| `core.js` | regras sem tela: validação, progresso, payload, envio |
| `app.js` | a jornada na tela |
| `apps-script/Code.gs` | recebedor que grava na planilha |
| `tests/core.test.js` | testes (`node --test site/tests/`) |

## Ligar a planilha (uns 10 minutos)

1. Crie uma planilha nova no Google Planilhas (ex.: "Craft das Férias: respostas").
2. Na planilha: **Extensões → Apps Script**.
3. Apague o que estiver no editor, cole todo o conteúdo de `apps-script/Code.gs` e salve.
4. **Implantar → Nova implantação**. Em "Tipo", escolha **App da Web**.
   - Executar como: **Eu** (a sua conta).
   - Quem pode acessar: **Qualquer pessoa**.
5. Clique em **Implantar** e autorize o acesso à planilha. O Google mostra um aviso de app não
   verificado: **Avançado → Acessar (não seguro)**. O app é seu; o aviso aparece em todo script
   pessoal.
6. Copie a **URL do app da Web** (termina em `/exec`) e cole em `config.js`:

   ```js
   window.CRAFT_CONFIG = { ENDPOINT_URL: "https://script.google.com/macros/s/.../exec" };
   ```

7. Teste:
   - abra a URL `/exec` no navegador: deve aparecer "o recebedor de respostas está no ar";
   - responda o questionário até o fim: a tela final diz "Resposta enviada!" e a aba
     **Respostas** ganha uma linha.

A primeira resposta cria o cabeçalho, com uma coluna por pergunta. Pergunta nova depois vira coluna
nova no fim. Quem responde de novo ganha outra linha, com data e hora: vale a mais recente. A coluna
`json_bruto` guarda o envio inteiro, por garantia.

**Mudou o `Code.gs`?** Implantar → Gerenciar implantações → editar (lápis) → Versão: **Nova
versão**. Assim a URL continua a mesma.

**Respostas que chegaram em `.json`** (de quem respondeu sem a URL ligada, ou quando o envio
falhou): o campo `answers` tem as mesmas chaves das colunas da planilha.

## Testar localmente

```sh
for f in site/*.js; do node --check "$f" || exit 1; done
node --test site/tests/
```

Para ver no navegador: duplo clique em `site/index.html`, ou `python3 -m http.server -d site 8000`
e abra `http://localhost:8000`. O progresso fica no `localStorage`; para recomeçar, use "começar do
zero" na abertura.

## Hospedar (decisão do Gabriel)

Qualquer hospedagem de arquivos estáticos serve; basta subir a pasta `site/` inteira (a pasta
`tests/` e este README podem ficar de fora). Opções gratuitas: GitHub Pages, Cloudflare Pages,
Netlify (arrastar a pasta no painel). Nada disso foi feito: publicar fica com o Gabriel.
