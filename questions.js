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

  var TASK_MANAGER = "Ctrl + Shift + Esc → Desempenho → ";

  var questions = [
    // ---------------- quem é ----------------
    {
      id: "quem",
      step: "quem",
      type: "group",
      title: "Quem é você?",
      fields: [
        {
          id: "nick",
          short: "Nick",
          label: "Seu nick no jogo",
          type: "text",
          required: true,
          maxLength: 32,
          placeholder: "Ex.: Steve_das_Ferias"
        },
        {
          id: "conta_original",
          short: "Conta original",
          label: "Tem Minecraft original?",
          type: "choice",
          required: true,
          options: [
            { value: "sim", label: "Sim (Microsoft)" },
            { value: "nao", label: "Não (offline)" },
            { value: "nao_sei", label: "Não sei" }
          ]
        },
        {
          id: "vai_jogar",
          short: "Vai jogar?",
          label: "Vai jogar nas férias?",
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
      title: "Do que você curte?",
      help: "Toque nos cards (mín. 1).",
      type: "multi",
      cards: true,
      required: true,
      errorMessage: "Marque pelo menos um estilo para continuar.",
      options: [
        { value: "aventura", label: "Aventura", tag: "Aventura", art: "aventura", hint: "tesouros e masmorras" },
        { value: "exploracao", label: "Exploração", tag: "Exploração", art: "exploracao", hint: "biomas e cavernas" },
        { value: "magia", label: "Magia", tag: "Magia", art: "magia", hint: "feitiços e poções" },
        { value: "tecnologia", label: "Tecnologia e máquinas", tag: "Máquinas", art: "tecnologia", hint: "fábricas e esteiras" },
        { value: "construcao", label: "Construção e decoração", tag: "Construção", art: "construcao", hint: "blocos e móveis" },
        { value: "chefoes", label: "Chefões e RPG", tag: "RPG", art: "chefoes", hint: "bosses e níveis" },
        { value: "sobrevivencia", label: "Sobrevivência difícil", tag: "Hardcore", art: "sobrevivencia", hint: "fome, frio e perigo" },
        { value: "fazenda", label: "Fazenda e culinária", tag: "Fazenda", art: "fazenda", hint: "plantar e cozinhar" },
        { value: "dimensoes", label: "Novas dimensões", tag: "Dimensões", art: "dimensoes", hint: "outros mundos" },
        { value: "criaturas", label: "Criaturas novas", tag: "Criaturas", art: "criaturas", hint: "bichos novos" },
        { value: "combate", label: "Armas e combate", tag: "Combate", art: "combate", hint: "espadas e lutas" },
        { value: "transporte", label: "Transporte", tag: "Transporte", art: "transporte", hint: "trens, barcos e balões" },
        { value: "terror", label: "Terror", tag: "Terror", art: "terror", hint: "sustos à noite" }
      ]
    },
    {
      id: "estilo_gosto",
      step: "estilo",
      type: "group",
      title: "Preferências",
      fields: [
        {
          id: "dificuldade",
          short: "Dificuldade",
          label: "Dificuldade",
          type: "choice",
          required: true,
          options: [
            { value: "facil", label: "Fácil" },
            { value: "normal", label: "No meio" },
            { value: "dificil", label: "Difícil" },
            { value: "tanto_faz", label: "Tanto faz" }
          ]
        },
        {
          id: "adora",
          short: "O que adora",
          label: "O que mais curte fazer?",
          type: "text",
          multiline: false,
          required: false,
          maxLength: 600,
          placeholder: "Ex.: minerar com a turma e construir"
        },
        {
          id: "detesta",
          short: "O que detesta",
          label: "O que não aguenta?",
          type: "text",
          multiline: false,
          required: false,
          maxLength: 600,
          placeholder: "Ex.: morrer e perder tudo"
        }
      ]
    },

    // ---------------- mods ----------------
    {
      id: "mods",
      step: "mods",
      type: "group",
      title: "Sobre mods",
      help: "Se não souber, só marque a primeira e avance.",
      fields: [
        {
          id: "jogou_modpack",
          short: "Já jogou modpack?",
          label: "Já jogou com mods?",
          type: "choice",
          required: true,
          options: [
            { value: "varios", label: "Sim, vários" },
            { value: "pouco", label: "Um ou dois" },
            { value: "nunca", label: "Nunca" }
          ]
        },
        {
          id: "quais_modpacks",
          short: "Quais",
          label: "Quais você lembra?",
          type: "text",
          multiline: false,
          required: false,
          maxLength: 600,
          placeholder: "Ex.: RLCraft, Pixelmon...",
          showIf: { id: "jogou_modpack", notIn: ["nunca"] }
        },
        {
          id: "tipo_modpack",
          short: "Modpack que quer",
          label: "Algum estilo de modpack em mente?",
          type: "text",
          multiline: false,
          required: false,
          maxLength: 800,
          placeholder: "Ex.: magia e chefão, mas leve"
        },
        {
          id: "mod_interessante",
          short: "Mod que viu",
          label: "Algum mod que você quer colocar?",
          type: "text",
          multiline: false,
          required: false,
          maxLength: 800,
          placeholder: "Ex.: aquele dos trens e engrenagens"
        }
      ]
    },

    // ---------------- ritmo ----------------
    {
      id: "ritmo",
      step: "ritmo",
      type: "group",
      title: "Quando você joga?",
      fields: [
        {
          id: "horas_semana",
          short: "Horas por semana",
          label: "Horas por semana",
          type: "choice",
          required: true,
          options: [
            { value: "ate3", label: "Até 3h" },
            { value: "3a6", label: "3h a 6h" },
            { value: "6a12", label: "6h a 12h" },
            { value: "mais12", label: "12h+" }
          ]
        },
        {
          id: "dias",
          short: "Dias",
          label: "Em que dias?",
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
          label: "Em que horários?",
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
      title: "Seu PC",
      help: "Não sabe? Deixe em branco.",
      fields: [
        {
          id: "tipo_pc",
          short: "Tipo de PC",
          label: "PC de mesa ou notebook?",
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
          label: "Qual sistema?",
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
          label: "Processador",
          type: "text",
          required: false,
          maxLength: 120,
          placeholder: "Ex.: Ryzen 5 3600",
          where: {
            windows: TASK_MANAGER + "\"CPU\" (nome em cima à direita).",
            mac: "Maçã → \"Sobre este Mac\" → Processador ou Chip.",
            linux: "Configurações → Sobre (ou lscpu no terminal)."
          }
        },
        {
          id: "placa_video",
          short: "Placa de vídeo",
          label: "Placa de vídeo",
          type: "text",
          required: false,
          maxLength: 120,
          placeholder: "Ex.: RTX 3060 Ti",
          where: {
            windows: TASK_MANAGER + "\"GPU\" (nome em cima à direita).",
            mac: "Maçã → \"Sobre este Mac\" → Gráficos ou Chip.",
            linux: "Configurações → Sobre → Gráficos."
          }
        }
      ]
    },
    {
      id: "hardware_mem",
      step: "hardware",
      type: "group",
      title: "Memória e internet",
      fields: [
        {
          id: "ram",
          short: "RAM",
          label: "Memória RAM",
          type: "choice",
          required: true,
          options: [
            { value: "4", label: "4 GB ou menos" },
            { value: "8", label: "8 GB" },
            { value: "12", label: "12 GB" },
            { value: "16", label: "16 GB" },
            { value: "32", label: "32 GB+" },
            { value: "nao_sei", label: "Não sei" }
          ],
          where: {
            windows: TASK_MANAGER + "\"Memória\" (total em cima à direita).",
            mac: "Maçã → \"Sobre este Mac\" → Memória.",
            linux: "Configurações → Sobre → Memória."
          }
        },
        {
          id: "disco",
          short: "Disco",
          label: "Disco (SSD ou HD?)",
          type: "choice",
          required: true,
          options: [
            { value: "ssd", label: "SSD" },
            { value: "hd", label: "HD" },
            { value: "nao_sei", label: "Não sei" }
          ],
          where: {
            windows: TASK_MANAGER + "\"Disco 0\" (mostra SSD ou HDD).",
            mac: "Sobre este Mac → Mais informações → Armazenamento.",
            linux: "App \"Discos\"."
          }
        },
        {
          id: "internet",
          short: "Internet",
          label: "Sua internet",
          type: "choice",
          required: true,
          options: [
            { value: "boa", label: "Boa" },
            { value: "media", label: "Média" },
            { value: "fraca", label: "Fraca" }
          ]
        }
      ]
    },

    // ---------------- enviar ----------------
    {
      id: "recado",
      step: "enviar",
      short: "Recado",
      title: "Algum recado pro Gabriel?",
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
