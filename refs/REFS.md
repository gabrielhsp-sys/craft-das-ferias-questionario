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
| (exemplo) `docs/enunciado.pdf` | o que o trabalho pede | OBRIGATÓRIO | requisitos, prazo, critérios, formato de entrega | — | professor, disciplina, data |
| (exemplo) `imagens/01-menu.png` + `html/01-menu.html` | como o menu se mexe | inspiração | o gesto, o ritmo | a moldura, o logo, o texto | link do pin e do autor |

Apague as linhas de exemplo quando puser as suas.

## docx, pptx e PDF

- **PDF**: o Claude Code lê direto; não precisa converter.
- **docx**: `ref.sh <projeto>` (ou `iniciar` de novo) gera `<nome>.docx.md` ao lado com o pandoc, se
  ele existir; o original fica. Sem pandoc, só a lista do que falta converter.
- **pptx**: nenhum conversor instalado (o pandoc não lê pptx). Exporte também como PDF ao lado
  (PowerPoint ou Google Slides: Arquivo → Baixar/Salvar como → PDF). Conversor para pptx
  (`python-pptx`, `markitdown`) só pelo gate de adoção (`ecosystem-tool-adoption`).
