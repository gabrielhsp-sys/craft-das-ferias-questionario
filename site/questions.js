/*
 * Etapas e telas do questionário, na ordem. Mudar pergunta é mexer só aqui.
 *
 * STEPS são as abas da barra creme (Quem é, Estilo, Mods, Ritmo, Hardware,
 * Enviar). Cada tela tem um campo `step` que a liga a uma aba; uma etapa pode
 * ter mais de uma tela.
 *
 * Tipos de tela:
 *   choice - escolha única; avança sozinha depois de um instante
 *   multi  - várias opções (opção com exclusive: true desmarca as outras);
 *            cards: true vira a grade de cards ilustrados (option.art = id da
 *            ilustração em pixelart.js, option.tag = etiqueta do canto)
 *   text   - texto livre (multiline: true vira caixa grande)
 *   group  - vários campos numa tela (fields), cada um choice, multi ou text
 *
 * showIf: { id, in: [...] } ou { id, notIn: [...] } mostra a tela (ou o campo
 * dentro de um group) só quando a resposta de outra pergunta bate.
 * where: { windows, mac, linux } diz onde achar a informação em cada sistema.
 */
(function (root) {
  var STEPS = [
    { id: "quem", label: "Quem é", title: "Quem é você", icon: "avatar" },
    { id: "estilo", label: "Estilo", title: "Seu estilo", icon: "espada" },
    { id: "mods", label: "Mods", title: "Mods", icon: "pocao" },
    { id: "ritmo", label: "Ritmo", title: "Seu ritmo", icon: "relogio" },
    { id: "hardware", label: "Hardware", title: "Seu PC", icon: "pc" },
    { id: "enviar", label: "Enviar", title: "Enviar", icon: "bau" }
  ];

  var TASK_MANAGER = "Aperte Ctrl + Shift + Esc, abra \"Desempenho\" e clique em ";

  var questions = [
    // ---------------- quem é ----------------
    {
      id: "quem",
      step: "quem",
      type: "group",
      title: "Crie o seu personagem",
      help: "Três perguntas rápidas para o Gabriel saber quem vem e preparar o programa de abrir o jogo.",
      fields: [
        {
          id: "nick",
          short: "Nick",
          label: "Qual é o seu nick no jogo?",
          help: "O nome que aparece em cima da sua cabeça no Minecraft. Se ainda não tem, invente um agora.",
          type: "text",
          required: true,
          maxLength: 32,
          placeholder: "Ex.: Steve_das_Ferias"
        },
        {
          id: "conta_original",
          short: "Conta original",
          label: "Você tem Minecraft original?",
          help: "Original é o comprado, que entra com conta da Microsoft. Os dois jeitos funcionam no servidor.",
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
          short: "Vai jogar?",
          label: "Você vai jogar mesmo nas férias?",
          help: "Serve para escolher o tamanho do servidor. \"Talvez\" é uma resposta honesta.",
          type: "choice",
          required: true,
          options: [
            { value: "sim", label: "Sim, tô dentro" },
            { value: "talvez", label: "Talvez" }
          ]
        }
      ]
    },

    // ---------------- estilo ----------------
    {
      id: "estilos",
      step: "estilo",
      short: "Estilos",
      title: "Do que você curte no jogo?",
      help: "Marque quantos quiser, pelo menos um. Toque de novo para desmarcar.",
      type: "multi",
      cards: true,
      required: true,
      errorMessage: "Marque pelo menos um estilo para continuar.",
      options: [
        { value: "aventura", label: "Aventura", tag: "Aventura", art: "aventura", hint: "sair por aí atrás de tesouro e masmorra" },
        { value: "exploracao", label: "Exploração", tag: "Exploração", art: "exploracao", hint: "ver lugares novos, cavernas e biomas" },
        { value: "magia", label: "Magia", tag: "Magia", art: "magia", hint: "feitiços, poções e varinhas" },
        { value: "tecnologia", label: "Tecnologia e máquinas", tag: "Máquinas", art: "tecnologia", hint: "esteiras, fábricas, coisas que trabalham sozinhas" },
        { value: "construcao", label: "Construção e decoração", tag: "Construção", art: "construcao", hint: "blocos e móveis novos para deixar a base bonita" },
        { value: "chefoes", label: "Chefões e RPG", tag: "RPG", art: "chefoes", hint: "monstros gigantes, níveis e equipamento" },
        { value: "sobrevivencia", label: "Sobrevivência difícil", tag: "Hardcore", art: "sobrevivencia", hint: "fome, frio e perigo de verdade" },
        { value: "fazenda", label: "Fazenda e culinária", tag: "Fazenda", art: "fazenda", hint: "plantar, criar bicho e cozinhar" },
        { value: "dimensoes", label: "Novas dimensões", tag: "Dimensões", art: "dimensoes", hint: "portais para outros mundos" },
        { value: "criaturas", label: "Criaturas novas", tag: "Criaturas", art: "criaturas", hint: "bichos e monstros que não existem no jogo normal" },
        { value: "combate", label: "Armas e combate", tag: "Combate", art: "combate", hint: "espadas, armaduras e lutas melhores" },
        { value: "transporte", label: "Transporte", tag: "Transporte", art: "transporte", hint: "trens, barcos, balões e afins" },
        { value: "terror", label: "Terror", tag: "Terror", art: "terror", hint: "sustos, escuro e coisa estranha à noite" }
      ]
    },
    {
      id: "estilo_gosto",
      step: "estilo",
      type: "group",
      title: "Do seu jeito",
      help: "Agora o tempero: quão difícil, o que você adora e o que você não aguenta.",
      fields: [
        {
          id: "dificuldade",
          short: "Dificuldade",
          label: "O jogo deve ser fácil ou difícil?",
          type: "choice",
          required: true,
          options: [
            { value: "facil", label: "Fácil", hint: "jogar de boa, sem estresse" },
            { value: "normal", label: "No meio", hint: "um pouco de perigo" },
            { value: "dificil", label: "Difícil", hint: "morrer mais e precisar se preparar" },
            { value: "tanto_faz", label: "Tanto faz" }
          ]
        },
        {
          id: "adora",
          short: "O que adora",
          label: "O que você mais curte fazer no Minecraft?",
          help: "Qualquer coisa vale: minerar, fazer fazenda, lutar, pegar cavalo, montar redstone, só conversar.",
          type: "text",
          multiline: true,
          required: false,
          maxLength: 600,
          placeholder: "Ex.: minerar com os amigos e fazer casa grande"
        },
        {
          id: "detesta",
          short: "O que detesta",
          label: "E o que você não aguenta?",
          help: "O que faz você querer fechar o jogo.",
          type: "text",
          multiline: true,
          required: false,
          maxLength: 600,
          placeholder: "Ex.: morrer e perder tudo, monstro demais"
        }
      ]
    },

    // ---------------- mods ----------------
    {
      id: "mods",
      step: "mods",
      type: "group",
      title: "Conte do seu jeito",
      help: "Mods são coisas que mudam o jogo: blocos, bichos, máquinas e magias novas. Um modpack é um pacote pronto de mods. Se não souber, deixe em branco.",
      fields: [
        {
          id: "tipo_modpack",
          short: "Modpack que quer",
          label: "Que tipo de modpack você quer?",
          help: "Do seu jeito, sem termo técnico.",
          type: "text",
          multiline: true,
          required: false,
          maxLength: 800,
          placeholder: "Ex.: um com muita magia e chefão, mas leve"
        },
        {
          id: "mod_interessante",
          short: "Mod que viu",
          label: "Já viu algum mod que acha interessante? Qual?",
          help: "Nome, link ou só o que ele faz (\"aquele que tem trem\").",
          type: "text",
          multiline: true,
          required: false,
          maxLength: 800,
          placeholder: "Ex.: aquele das esteiras e engrenagens"
        },
        {
          id: "jogou_modpack",
          short: "Já jogou modpack?",
          label: "Já jogou Minecraft com mods?",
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
          short: "Quais",
          label: "Quais você lembra?",
          help: "Se lembrar o nome, ótimo. Se não, conte do que lembra e se gostou.",
          type: "text",
          multiline: true,
          required: false,
          maxLength: 600,
          placeholder: "Ex.: um que tinha dragão",
          showIf: { id: "jogou_modpack", notIn: ["nunca"] }
        }
      ]
    },

    // ---------------- ritmo ----------------
    {
      id: "ritmo",
      step: "ritmo",
      type: "group",
      title: "Quando você joga?",
      help: "Um chute para as férias está ótimo. Serve para marcar as sessões com todo mundo junto.",
      fields: [
        {
          id: "horas_semana",
          short: "Horas por semana",
          label: "Quantas horas por semana?",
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
          short: "Dias",
          label: "Em que dias?",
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
          short: "Horários",
          label: "E em que horários?",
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
        }
      ]
    },

    // ---------------- hardware ----------------
    {
      id: "hardware_pc",
      step: "hardware",
      type: "group",
      title: "O computador em que você vai jogar",
      help: "Serve para o modpack rodar liso até no PC mais fraco da turma. Não sabe alguma coisa? Deixe em branco e siga.",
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
          type: "text",
          required: false,
          maxLength: 120,
          placeholder: "Ex.: Ryzen 5 3600",
          where: {
            windows: TASK_MANAGER + "\"CPU\". O nome aparece em cima, à direita.",
            mac: "Menu da maçã, \"Sobre este Mac\". Aparece em \"Processador\" ou \"Chip\".",
            linux: "\"Configurações\", \"Sobre\". Ou rode lscpu no terminal."
          }
        },
        {
          id: "placa_video",
          short: "Placa de vídeo",
          label: "Qual é a placa de vídeo?",
          type: "text",
          required: false,
          maxLength: 120,
          placeholder: "Ex.: RTX 3060 Ti",
          where: {
            windows: TASK_MANAGER + "\"GPU\". O nome aparece em cima, à direita. Se tiver duas, escreva as duas.",
            mac: "Menu da maçã, \"Sobre este Mac\". Aparece em \"Gráficos\" ou \"Chip\".",
            linux: "\"Configurações\", \"Sobre\", na linha \"Gráficos\"."
          }
        }
      ]
    },
    {
      id: "hardware_mem",
      step: "hardware",
      type: "group",
      title: "Memória, disco e internet",
      help: "Quase lá. Se não souber, escolha \"Não sei\".",
      fields: [
        {
          id: "ram",
          short: "RAM",
          label: "Quanta memória (RAM) ele tem?",
          type: "choice",
          required: true,
          options: [
            { value: "4", label: "4 GB ou menos" },
            { value: "8", label: "8 GB" },
            { value: "12", label: "12 GB" },
            { value: "16", label: "16 GB" },
            { value: "32", label: "32 GB ou mais" },
            { value: "nao_sei", label: "Não sei" }
          ],
          where: {
            windows: TASK_MANAGER + "\"Memória\". O total aparece em cima, à direita.",
            mac: "Menu da maçã, \"Sobre este Mac\", na linha \"Memória\".",
            linux: "\"Configurações\", \"Sobre\", na linha \"Memória\"."
          }
        },
        {
          id: "disco",
          short: "Disco",
          label: "O disco é SSD ou HD?",
          help: "O SSD deixa o jogo carregar bem mais rápido.",
          type: "choice",
          required: true,
          options: [
            { value: "ssd", label: "SSD" },
            { value: "hd", label: "HD" },
            { value: "nao_sei", label: "Não sei" }
          ],
          where: {
            windows: TASK_MANAGER + "\"Disco 0\". Em cima aparece SSD ou HDD.",
            mac: "Menu da maçã, \"Sobre este Mac\", \"Mais informações\" ou \"Relatório do Sistema\", \"Armazenamento\": mostra o tipo do disco.",
            linux: "O app \"Discos\" mostra o tipo."
          }
        },
        {
          id: "internet",
          short: "Internet",
          label: "Como é a sua internet?",
          type: "choice",
          required: true,
          options: [
            { value: "boa", label: "Boa", hint: "vídeo e chamada não travam" },
            { value: "media", label: "Média", hint: "às vezes trava" },
            { value: "fraca", label: "Fraca", hint: "trava bastante" }
          ]
        }
      ]
    },

    // ---------------- enviar ----------------
    {
      id: "recado",
      step: "enviar",
      short: "Recado",
      title: "Algum recado para o Gabriel?",
      help: "Ideia, pedido, dúvida. Pode deixar em branco.",
      type: "text",
      multiline: true,
      required: false,
      maxLength: 1000,
      placeholder: "Ex.: bora jogar no réveillon!"
    }
  ];

  questions.STEPS = STEPS;
  root.CRAFT_QUESTIONS = questions;
  root.CRAFT_STEPS = STEPS;
  if (typeof module !== "undefined" && module.exports) module.exports = questions;
})(typeof window !== "undefined" ? window : globalThis);
