/*
 * Telas do questionário, na ordem. Mudar pergunta é mexer só aqui.
 *
 * Tipos de tela:
 *   choice   - escolha única; avança sozinha depois de um instante
 *   multi    - várias opções (opção com exclusive: true desmarca as outras)
 *   text     - texto livre (multiline: true vira caixa grande)
 *   scale    - par "isto ou aquilo": options = [esquerda, tanto faz, direita]
 *   hardware - bloco com vários campos (fields), cada um choice ou text;
 *              detect: "gpu" | "ram" | "os" preenche com o chute do navegador
 *
 * showIf: { id, in: [...] } ou { id, notIn: [...] } mostra a tela só quando a
 * resposta de outra pergunta bate.
 */
(function (root) {
  var STYLE_HELP = "Não tem resposta certa. Se ficar no meio, escolha \"tanto faz\".";

  function pair(id, short, title, help, left, right) {
    return {
      id: id,
      block: "Seu estilo",
      short: short,
      title: title,
      help: help || STYLE_HELP,
      type: "scale",
      required: true,
      options: [
        left,
        { value: "tanto_faz", label: "Tanto faz" },
        right
      ]
    };
  }

  var questions = [
    // ---------------- quem é ----------------
    {
      id: "nick",
      block: "Quem é você",
      short: "Nick",
      title: "Qual é o seu nick no jogo?",
      help: "O nome que aparece em cima da sua cabeça no Minecraft. Se ainda não tem, invente um agora.",
      type: "text",
      required: true,
      maxLength: 32,
      placeholder: "ex.: Steve_das_Ferias"
    },
    {
      id: "conta_original",
      block: "Quem é você",
      short: "Conta original",
      title: "Você tem Minecraft original?",
      help: "Original é o comprado, que entra com conta da Microsoft. Os dois jeitos vão funcionar no servidor; é só para preparar o programa de abrir o jogo.",
      type: "choice",
      required: true,
      options: [
        { value: "sim", label: "Sim, tenho original" },
        { value: "nao", label: "Não, jogo sem conta original" },
        { value: "nao_sei", label: "Não sei" }
      ]
    },
    {
      id: "vai_jogar",
      block: "Quem é você",
      short: "Vai jogar?",
      title: "Você vai jogar mesmo nas férias?",
      help: "Serve para escolher o tamanho do servidor. Sem compromisso: \"talvez\" é uma resposta honesta.",
      type: "choice",
      required: true,
      options: [
        { value: "sim", label: "Sim, tô dentro" },
        { value: "talvez", label: "Talvez" }
      ]
    },

    // ---------------- estilo ----------------
    pair("estilo_aventura_decoracao", "Aventura ou decoração",
      "Você prefere aventura ou decoração?", null,
      { value: "aventura", label: "Aventura", hint: "sair por aí, lutar, achar tesouro" },
      { value: "decoracao", label: "Decoração", hint: "deixar a casa e a base bonitas" }),
    pair("estilo_explorar_construir", "Explorar ou construir",
      "Explorar ou construir?", null,
      { value: "explorar", label: "Explorar", hint: "ver lugares novos, cavernas, outros mundos" },
      { value: "construir", label: "Construir", hint: "ficar num lugar e levantar coisa grande" }),
    pair("estilo_facil_dificil", "Fácil ou difícil",
      "O jogo deve ser fácil ou difícil?",
      "Difícil é morrer mais e precisar se preparar. Fácil é jogar de boa, sem estresse.",
      { value: "facil", label: "Fácil", hint: "de boa, sem estresse" },
      { value: "dificil", label: "Difícil", hint: "desafio de verdade" }),
    pair("estilo_maquinas_magia", "Máquinas ou magia",
      "Máquinas ou magia?",
      "Máquinas: esteiras, fábricas, coisas que trabalham sozinhas. Magia: feitiços, poções, varinhas.",
      { value: "maquinas", label: "Máquinas", hint: "fábricas e engenhocas" },
      { value: "magia", label: "Magia", hint: "feitiços e poções" }),
    pair("estilo_chefoes_tranquilidade", "Chefões ou tranquilidade",
      "Chefões ou tranquilidade?",
      "Chefões são monstros gigantes para derrotar em grupo.",
      { value: "chefoes", label: "Chefões", hint: "monstros gigantes em grupo" },
      { value: "tranquilidade", label: "Paz e sossego", hint: "fazenda, pesca, sem pressa" }),
    {
      id: "adora",
      block: "Seu estilo",
      short: "O que adora",
      title: "O que você mais curte fazer no Minecraft?",
      help: "Qualquer coisa vale: minerar, fazer fazenda, PvP, pegar cavalo, montar redstone, só conversar...",
      type: "text",
      multiline: true,
      required: false,
      maxLength: 600,
      placeholder: "Escreva do seu jeito"
    },
    {
      id: "detesta",
      block: "Seu estilo",
      short: "O que detesta",
      title: "E o que você não aguenta?",
      help: "O que faz você querer fechar o jogo. Ex.: morrer e perder tudo, monstro demais, coisa complicada demais.",
      type: "text",
      multiline: true,
      required: false,
      maxLength: 600,
      placeholder: "Pode reclamar à vontade"
    },

    // ---------------- experiência ----------------
    {
      id: "jogou_modpack",
      block: "Experiência",
      short: "Já jogou modpack?",
      title: "Já jogou Minecraft com mods?",
      help: "Mods são coisas que mudam o jogo: blocos, bichos, máquinas, magias novas. Um modpack é um pacote pronto de mods.",
      type: "choice",
      required: true,
      options: [
        { value: "varios", label: "Sim, vários" },
        { value: "pouco", label: "Um ou dois" },
        { value: "nunca", label: "Nunca joguei" }
      ]
    },
    {
      id: "quais_modpacks",
      block: "Experiência",
      short: "Quais",
      title: "Quais você lembra?",
      help: "Se lembrar o nome, ótimo. Se não, conte do que lembra (ex.: \"um que tinha dragão\") e se gostou.",
      type: "text",
      multiline: true,
      required: false,
      maxLength: 600,
      placeholder: "Nome ou o que lembra",
      showIf: { id: "jogou_modpack", notIn: ["nunca"] }
    },

    // ---------------- ritmo ----------------
    {
      id: "horas_semana",
      block: "Seu ritmo",
      short: "Horas por semana",
      title: "Quantas horas por semana você acha que joga?",
      help: "Um chute nas férias está ótimo.",
      type: "choice",
      required: true,
      options: [
        { value: "ate3", label: "Até 3 horas" },
        { value: "3a6", label: "De 3 a 6 horas" },
        { value: "6a12", label: "De 6 a 12 horas" },
        { value: "mais12", label: "Mais de 12 horas" }
      ]
    },
    {
      id: "dias",
      block: "Seu ritmo",
      short: "Dias",
      title: "Em que dias você costuma poder jogar?",
      help: "Marque todos que servem.",
      type: "multi",
      required: true,
      options: [
        { value: "seg", label: "Segunda" },
        { value: "ter", label: "Terça" },
        { value: "qua", label: "Quarta" },
        { value: "qui", label: "Quinta" },
        { value: "sex", label: "Sexta" },
        { value: "sab", label: "Sábado" },
        { value: "dom", label: "Domingo" },
        { value: "nao_sei", label: "Ainda não sei", exclusive: true }
      ]
    },
    {
      id: "horarios",
      block: "Seu ritmo",
      short: "Horários",
      title: "E em que horários?",
      help: "Marque todos que servem.",
      type: "multi",
      required: true,
      options: [
        { value: "manha", label: "Manhã" },
        { value: "tarde", label: "Tarde" },
        { value: "noite", label: "Noite" },
        { value: "madrugada", label: "Madrugada" },
        { value: "nao_sei", label: "Ainda não sei", exclusive: true }
      ]
    },

    // ---------------- hardware ----------------
    {
      id: "no_pc_do_jogo",
      block: "Seu computador",
      short: "Respondendo do PC do jogo?",
      title: "Você está respondendo do computador em que vai jogar?",
      help: "Se sim, a gente tenta adivinhar algumas peças pelo navegador e você só confere.",
      type: "choice",
      required: true,
      options: [
        { value: "sim", label: "Sim, estou nele agora" },
        { value: "nao", label: "Não, estou no celular ou em outro aparelho" }
      ]
    },
    {
      id: "hardware_pc",
      block: "Seu computador",
      title: "Sobre o computador em que você vai jogar",
      help: "Serve para o modpack rodar liso até no PC mais fraco da turma. Se não souber algo, tudo bem.",
      type: "hardware",
      fields: [
        {
          id: "tipo_pc",
          short: "Tipo de PC",
          label: "É um PC de mesa ou um notebook?",
          type: "choice",
          required: true,
          options: [
            { value: "desktop", label: "PC de mesa" },
            { value: "notebook", label: "Notebook" }
          ]
        },
        {
          id: "sistema",
          short: "Sistema",
          label: "Qual sistema ele usa?",
          type: "choice",
          required: true,
          detect: "os",
          options: [
            { value: "windows", label: "Windows" },
            { value: "macos", label: "Mac" },
            { value: "linux", label: "Linux" },
            { value: "nao_sei", label: "Não sei" }
          ]
        },
        {
          id: "processador",
          short: "Processador",
          label: "Qual é o processador?",
          help: "No Windows: aperte Ctrl + Shift + Esc, abra \"Desempenho\" e clique em \"CPU\"; o nome aparece em cima, à direita. No Mac: menu da maçã, \"Sobre este Mac\". No Linux: abra \"Configurações\", \"Sobre\". Ex.: Intel Core i5-10400, Ryzen 5 3600.",
          type: "text",
          required: false,
          detect: "cpu",
          maxLength: 120,
          placeholder: "ex.: Ryzen 5 3600, ou \"não sei\""
        },
        {
          id: "placa_video",
          short: "Placa de vídeo",
          label: "Qual é a placa de vídeo?",
          help: "No Windows: aperte Ctrl + Shift + Esc, abra \"Desempenho\" e clique em \"GPU\"; o nome aparece em cima, à direita. No Mac: menu da maçã, \"Sobre este Mac\" (\"Gráficos\" ou \"Chip\"). No Linux: \"Configurações\", \"Sobre\". Ex.: GTX 1650, RTX 3060, Intel UHD.",
          type: "text",
          required: false,
          detect: "gpu",
          maxLength: 120,
          placeholder: "ex.: GTX 1650, ou \"não sei\""
        }
      ]
    },
    {
      id: "hardware_mem",
      block: "Seu computador",
      title: "Memória, disco e internet",
      help: "Memória é a RAM. No Windows: Ctrl + Shift + Esc, \"Desempenho\", \"Memória\"; o total aparece em cima, à direita. No Mac: menu da maçã, \"Sobre este Mac\". No Linux: \"Configurações\", \"Sobre\".",
      type: "hardware",
      fields: [
        {
          id: "ram",
          short: "RAM",
          label: "Quanta memória (RAM) ele tem?",
          type: "choice",
          required: true,
          detect: "ram",
          options: [
            { value: "4", label: "4 GB ou menos" },
            { value: "8", label: "8 GB" },
            { value: "12", label: "12 GB" },
            { value: "16", label: "16 GB" },
            { value: "32", label: "32 GB ou mais" },
            { value: "nao_sei", label: "Não sei" }
          ]
        },
        {
          id: "disco",
          short: "Disco",
          label: "O disco é SSD ou HD?",
          help: "No Windows: Ctrl + Shift + Esc, \"Desempenho\", \"Disco 0\"; em cima aparece SSD ou HDD. Mac de 2018 para cá é SSD. No Linux: o app \"Discos\" mostra o tipo. O SSD deixa o jogo carregar bem mais rápido.",
          type: "choice",
          required: true,
          options: [
            { value: "ssd", label: "SSD" },
            { value: "hd", label: "HD" },
            { value: "nao_sei", label: "Não sei" }
          ]
        },
        {
          id: "internet",
          short: "Internet",
          label: "Como é a sua internet?",
          type: "choice",
          required: true,
          options: [
            { value: "boa", label: "Boa: vídeo e chamada não travam" },
            { value: "media", label: "Média: às vezes trava" },
            { value: "fraca", label: "Fraca: trava bastante" }
          ]
        }
      ]
    },

    // ---------------- recado ----------------
    {
      id: "recado",
      block: "Fechou",
      short: "Recado",
      title: "Algum recado para o Gabriel?",
      help: "Ideia, pedido, mod que você quer muito, dúvida. Pode deixar em branco.",
      type: "text",
      multiline: true,
      required: false,
      maxLength: 1000,
      placeholder: "Fala aí"
    }
  ];

  root.CRAFT_QUESTIONS = questions;
  if (typeof module !== "undefined" && module.exports) module.exports = questions;
})(typeof window !== "undefined" ? window : globalThis);
