# Refs deste projeto

Uma linha por referência. O agente lê este arquivo **antes** de propor qualquer coisa e abre os
arquivos listados. Coluna **peso**: `OBRIGATÓRIO` = seguir à risca (enunciado, código base do
professor, requisito do cliente); `inspiração` = direção, não cópia (D-254): extraia o princípio,
respeite "o que NÃO trazer", nunca clone um layout inteiro.

Pastas (tudo aqui fica fora do Git, menos este arquivo; em repositório de grupo, nem ele; D-263):

- `docs/`: PDF, docx, pptx, enunciado, artigos, slides do professor.
- `codigo/`: código base, exemplos do professor, libs de referência.
- `imagens/`: prints e imagens do Pinterest.
- `html/`: réplicas HTML do Gemini, com o nome da imagem (`03-menu.png` → `03-menu.html`).

| arquivo | para que serve | peso | o que seguir / o que pegar | o que NÃO trazer | de onde veio |
|---|---|---|---|---|---|
| `html/code(2).html` | réplica do Gemini que mistura as capturas: "meio que como eu quero o site" | **base do visual do questionário** (decisão do Gabriel, 2026-12-16, depois da v1 achada "nada a ver com as refs": seguir de perto e reaproveitar o CSS; vale mais que a regra autoral padrão) | paleta, fontes, botões 3D, título pixel gigante, hero com cena em pixel art, painel com ameias, HUD, barra de abas creme, cards ilustrados com etiqueta, painel ciano, faixa dourada, técnica de pixel art em canvas | logo e marca do Minecraft, conteúdo de loja (preços, moedas, cupom, compra, trailers) | Gemini, Gabriel, 2026-12-16 |
| `imagens/Captura de tela 2026-12-16 111835.png`, `112109.png`, `112120.png` | site oficial do Minecraft: topo, cards de jogos, faixa do marketplace e trailers | inspiração | clima, botão verde, títulos pixelados | logo, marca, imagens oficiais, estrutura de loja | minecraft.net, capturas do Gabriel, 2026-12-16 |
| `imagens/Captura de tela 2026-12-16 112259.png` | galeria de pixel art (Pinterest) | inspiração | paleta creme e escura, títulos em pixel | as imagens dos artistas, o texto | Pinterest, captura do Gabriel, 2026-12-16 |


## docx, pptx e PDF

- **PDF**: o Claude Code lê direto; não precisa converter.
- **docx**: `ref.sh <projeto>` (ou `iniciar` de novo) gera `<nome>.docx.md` ao lado com o pandoc, se
  ele existir; o original fica. Sem pandoc, só a lista do que falta converter.
- **pptx**: nenhum conversor instalado (o pandoc não lê pptx). Exporte também como PDF ao lado
  (PowerPoint ou Google Slides: Arquivo → Baixar/Salvar como → PDF). Conversor para pptx
  (`python-pptx`, `markitdown`) só pelo gate de adoção (`ecosystem-tool-adoption`).
