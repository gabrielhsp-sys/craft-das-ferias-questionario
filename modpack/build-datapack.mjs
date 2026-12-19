#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

function loadAdmZip() {
  const candidates = [
    'adm-zip',
    path.resolve(__dirname, '..', 'launcher', 'node_modules', 'adm-zip')
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // try next
    }
  }
  throw new Error(
    'Dependência "adm-zip" não encontrada. Rode `npm install` dentro de `launcher/` primeiro.'
  );
}

/**
 * Wraps a JSON string in SNBT single quotes, escaping backslashes and single quotes
 * so Minecraft's SNBT parser hands intact JSON escapes (like \n) to the text component parser.
 *
 * @param {string} jsonStr
 * @returns {string}
 */
export function escapeSnbtSingleQuoted(jsonStr) {
  return `'${String(jsonStr).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function txt(text, opts = {}) {
  return { text, ...opts };
}

function linkPage(label, pageNumber, color = 'dark_green') {
  return {
    text: label,
    color,
    bold: false,
    underlined: true,
    clickEvent: { action: 'change_page', value: String(pageNumber) },
    hoverEvent: { action: 'show_text', contents: `Ir para pagina ${pageNumber}` }
  };
}

function cmdLink(label, command, color = 'dark_aqua') {
  return {
    text: label,
    color,
    underlined: true,
    clickEvent: { action: 'suggest_command', value: command },
    hoverEvent: { action: 'show_text', contents: `Clique para usar ${command}` }
  };
}

/**
 * Builds the structured pages (JSON text components) for the Craft das Férias server guide.
 * Uses dark ink colors suited for Minecraft's warm parchment book background and <= 13 wrapped lines per page.
 *
 * @returns {Array<Array<object>>}
 */
export function createGuidePages() {
  return [
    // Page 1: Cover + Clickable Index (keep each line <= 19 chars so nothing wraps)
    [
      txt(' CRAFT DAS FERIAS\n', { color: 'dark_green', bold: true }),
      txt('ATM9 No Frills 1.20\n', { color: 'gold', bold: true }),
      txt('Indice (clique):\n', { color: 'black', bold: true }),
      linkPage('1. Primeiros Passos\n', 2),
      linkPage('2. Voz e Sua Skin\n', 3),
      linkPage('3. Base/Times FTB\n', 5),
      linkPage('4. Comandos & Praca\n', 6),
      linkPage('5. Morte e Mochila\n', 7),
      linkPage('6. JEI, Mapa, Loot\n', 8),
      linkPage('7. Mundo & Bosses\n', 9),
      linkPage('8. Sabor ATM 10\n', 10),
      linkPage('9. Fotos/Emote/Mail\n', 13),
      linkPage('10. Progressao/Fim', 14)
    ],

    // Page 2: First Steps
    [
      txt('1. Primeiros Passos\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Quests: ', { color: 'black', bold: true }),
      txt('no inv (E), clique no Livro no topo esq.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Ultimine: ', { color: 'black', bold: true }),
      txt('segure ', { color: 'dark_gray' }),
      txt('`', { color: 'dark_blue', bold: true }),
      txt(' (abaixo do ESC) ao minerar veios.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Voz: ', { color: 'black', bold: true }),
      txt('aperte ', { color: 'dark_gray' }),
      txt('V', { color: 'dark_blue', bold: true }),
      txt(' para ajustar o mic.', { color: 'dark_gray' })
    ],

    // Page 3: Simple Voice Chat
    [
      txt('2. Voz no Jogo\n', { color: 'dark_green', bold: true }),
      txt('Usa ', { color: 'black' }),
      txt('Simple Voice Chat', { color: 'dark_aqua', bold: true }),
      txt(' por proximidade!\n', { color: 'black' }),
      txt('• ', { color: 'gold' }),
      txt('Aperte ', { color: 'dark_gray' }),
      txt('V', { color: 'dark_blue', bold: true }),
      txt(' p/ ativacao ou Push-to-Talk.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Grupos', { color: 'dark_green', bold: true }),
      txt(' no menu V p/ falar de longe.\n', { color: 'dark_gray' }),
      txt('• Sem som? Veja ', { color: 'dark_gray' }),
      txt('V -> Config.', { color: 'black', bold: true })
    ],

    // Page 4: Skins (/skin)
    [
      txt('3. Sua Skin (/skin)\n', { color: 'dark_green', bold: true }),
      txt('Microsoft e Offline usam skin aqui!\n\n', { color: 'dark_gray' }),
      txt('Clique p/ usar:\n', { color: 'black', bold: true }),
      cmdLink('/skin set <Nick>\n', '/skin set '),
      txt('(conta oficial)\n', { color: 'dark_gray' }),
      cmdLink('/skin set <URL>\n', '/skin set '),
      cmdLink('/skin clear', '/skin clear')
    ],

    // Page 5: FTB Teams & FTB Chunks
    [
      txt('4. Base e Times FTB\n', { color: 'dark_green', bold: true }),
      txt('No inv (', { color: 'black' }),
      txt('E', { color: 'dark_blue', bold: true }),
      txt('), topo esq.:\n', { color: 'black' }),
      txt('• ', { color: 'gold' }),
      txt('FTB Teams: ', { color: 'black', bold: true }),
      txt('grupo p/ quests e terras.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('FTB Chunks: ', { color: 'black', bold: true }),
      txt('clique esq. protege base; ', { color: 'dark_gray' }),
      txt('Shift+Clique', { color: 'dark_blue', bold: true }),
      txt(' forca chunk!', { color: 'dark_gray' })
    ],

    // Page 6: Teleports & Essential Commands
    [
      txt('5. Comandos & Praca\n', { color: 'dark_green', bold: true }),
      cmdLink('/sethome', '/sethome'),
      txt(' / ', { color: 'dark_gray' }),
      cmdLink('/home\n', '/home'),
      txt('(1 home; 30 min)\n', { color: 'dark_gray' }),
      cmdLink('/spawn\n', '/spawn'),
      cmdLink('/rtp', '/rtp'),
      txt(' (aleatorio; 2h)\n', { color: 'dark_gray' }),
      cmdLink('/tpa <amigo>\n', '/tpa '),
      cmdLink('/tpaccept\n', '/tpaccept'),
      cmdLink('/trashcan', '/trashcan'),
      txt(' ', { color: 'dark_gray' }),
      cmdLink('/enderchest\n', '/enderchest'),
      txt('Spawn tem Waystone!', { color: 'dark_green', bold: true })
    ],

    // Page 7: Death, Backpacks & Carry On
    [
      txt('6. Morte & Mochila\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Lapide: ', { color: 'black', bold: true }),
      txt('ganha Chave p/ recuperar itens!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Mochilas: ', { color: 'black', bold: true }),
      txt('upgrades de ima e crafting.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Carry On: ', { color: 'black', bold: true }),
      txt('Shift+Dir. (mao vazia) move baus!', { color: 'dark_gray' })
    ],

    // Page 8: JEI, JourneyMap & Lootr
    [
      txt('7. JEI, Mapa & Loot\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('JEI (no E): ', { color: 'black', bold: true }),
      txt('R', { color: 'dark_blue', bold: true }),
      txt(' receita, ', { color: 'dark_gray' }),
      txt('U', { color: 'dark_blue', bold: true }),
      txt(' usos, @mod; mostra breeding (JEBr)!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Mapa: ', { color: 'black', bold: true }),
      txt('J', { color: 'dark_blue', bold: true }),
      txt(' mapa; ', { color: 'dark_gray' }),
      txt('B', { color: 'dark_blue', bold: true }),
      txt(' waypoint.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Lootr: ', { color: 'black', bold: true }),
      txt('loot proprio p/ cada um!', { color: 'dark_gray' })
    ],

    // Page 9: World, Bosses & Exploration Extras
    [
      txt('8. Mundo & Bosses\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Mundos & Dungeons: ', { color: 'dark_aqua', bold: true }),
      txt("YUNG's, Towns, Explorify, Structory!\n", { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Bosses: ', { color: 'dark_red', bold: true }),
      txt("Mowzie's Mobs e Cataclysm.\n", { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Tempad / Macaw: ', { color: 'black', bold: true }),
      txt('portais e decoracao!', { color: 'dark_gray' })
    ],

    // Page 10: Hyperbox, Tesseract, Chunk Loaders & SFM
    [
      txt('9. Hyperbox & Automa\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Hyperbox: ', { color: 'black', bold: true }),
      txt('sala 13x13x13 num bloco (igual Compact Machines); cabos nas 6 faces!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Tesseract + Chunks: ', { color: 'black', bold: true }),
      txt('TP sem fio + Chunk Loaders.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('SFM: ', { color: 'black', bold: true }),
      txt('logistica programavel.', { color: 'dark_gray' })
    ],

    // Page 11: ATM 10 Flavor (Relics, Theurgy, MFFS, Dummy)
    [
      txt('10. Sabor ATM 10\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Relics + Artifacts: ', { color: 'black', bold: true }),
      txt('itens RPG com niveis e skills!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Theurgy: ', { color: 'black', bold: true }),
      txt('alquimia p/ multiplicar minerios.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('MFFS & Dummy: ', { color: 'black', bold: true }),
      txt('escudos de forca e boneco de DPS!', { color: 'dark_gray' })
    ],

    // Page 12: Ars Additions, Piglins, Fishing & Enchantments
    [
      txt('11. Magia & Extras\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Ars+ / Glyphs: ', { color: 'black', bold: true }),
      txt('santuarios e novas magias.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Easy Piglins: ', { color: 'black', bold: true }),
      txt('trocas em 1 bloco.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Aquaculture / Apoth.: ', { color: 'black', bold: true }),
      txt('pesca e Shift p/ ler encantos!', { color: 'dark_gray' })
    ],

    // Page 13: Social & Vacation Extras (Camera Mod, Emotecraft, Mighty Mail)
    [
      txt('12. Fotos & Correio\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Camera Mod: ', { color: 'black', bold: true }),
      txt('tire fotos e pendure em quadros!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Emotecraft: ', { color: 'black', bold: true }),
      txt('abra o menu de emotes e dancinhas.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Mighty Mail: ', { color: 'black', bold: true }),
      txt('caixas de correio entre bases!', { color: 'dark_gray' })
    ],

    // Page 14: Progression Early -> Mid
    [
      txt('13. Early -> Mid\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Silent Gear: ', { color: 'black', bold: true }),
      txt('ferramentas reparaveis.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Waystones: ', { color: 'black', bold: true }),
      txt('ative p/ viajar rapido.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Energia: ', { color: 'black', bold: true }),
      txt('Powah, Mekanism ou Thermal + Pipez!', { color: 'dark_gray' })
    ],

    // Page 15: Progression Mid -> End
    [
      txt('14. Mid -> End Game\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Armazem: ', { color: 'black', bold: true }),
      txt('AE2 ou Refined Storage.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Recursos: ', { color: 'black', bold: true }),
      txt('Mystical, Bees e Hostile Net.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Fim: ', { color: 'black', bold: true }),
      txt('Ars, Botania, Ad Astra -> ', { color: 'dark_gray' }),
      txt('ATM Star!', { color: 'dark_purple', bold: true })
    ],

    // Page 16: Golden Rules & Re-obtain Guide
    [
      txt('15. Regras & Reabrir\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Sem lag-machines: ', { color: 'black', bold: true }),
      txt('desligue mob farms paradas.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Respeite o grupo.\n\n', { color: 'black', bold: true }),
      txt('Perdeu o livro?\n', { color: 'black', bold: true }),
      cmdLink('/trigger guia\n', '/trigger guia'),
      linkPage('<< Voltar Indice', 1, 'dark_blue')
    ]
  ];
}

/**
 * Estimates the maximum rendered lines of a Minecraft book page (approx 19 chars/line width).
 *
 * @param {Array<object>} components
 * @returns {number}
 */
export function estimatePageLines(components) {
  const plain = components.map((c) => String(c.text || '')).join('');
  return plain
    .split('\n')
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 19)), 0);
}

/**
 * Builds the `give @s minecraft:written_book{...}` command for the guide book.
 *
 * @returns {string}
 */
export function buildGiveBookCommand() {
  const pages = createGuidePages();
  const snbtPages = pages.map((page) => escapeSnbtSingleQuoted(JSON.stringify(page)));
  return (
    'give @s minecraft:written_book{' +
    'title:"Guia do Servidor",' +
    'author:"Craft das Ferias",' +
    'generation:0,' +
    `pages:[${snbtPages.join(',')}]` +
    '} 1'
  );
}

/**
 * Builds the `construir_praca` function that creates the "Praca de Spawn das Ferias"
 * around BedHosting world spawn (0, 71, 32) on solid ground y=70.
 *
 * @returns {string}
 */
export function buildSpawnPlazaMcfunction() {
  const cmds = [
    'forceload add -16 16 16 48',
    'fill -4 71 28 4 77 36 minecraft:air',
    'fill -4 63 28 4 69 36 minecraft:stone_bricks',
    'fill -4 70 28 4 70 36 minecraft:stone_bricks',
    'fill -3 70 29 3 70 35 minecraft:polished_andesite',
    'fill -3 70 32 3 70 32 minecraft:oak_planks',
    'fill 0 70 29 0 70 35 minecraft:oak_planks',
    'setblock 0 70 32 minecraft:chiseled_stone_bricks',
    'fill -5 70 31 -5 70 33 minecraft:stone_brick_stairs[facing=east]',
    'fill -5 71 31 -5 73 33 minecraft:air',
    'fill 5 70 31 5 70 33 minecraft:stone_brick_stairs[facing=west]',
    'fill 5 71 31 5 73 33 minecraft:air',
    'fill -1 70 37 1 70 37 minecraft:stone_brick_stairs[facing=north]',
    'fill -1 71 37 1 73 37 minecraft:air',
    'fill -4 71 28 -4 73 28 minecraft:stripped_oak_log',
    'fill 4 71 28 4 73 28 minecraft:stripped_oak_log',
    'fill -4 71 36 -4 73 36 minecraft:stripped_oak_log',
    'fill 4 71 36 4 73 36 minecraft:stripped_oak_log',
    'setblock -4 74 28 minecraft:oak_slab[type=bottom]',
    'setblock 4 74 28 minecraft:oak_slab[type=bottom]',
    'setblock -4 74 36 minecraft:oak_slab[type=bottom]',
    'setblock 4 74 36 minecraft:oak_slab[type=bottom]',
    'fill -3 71 28 -2 71 28 minecraft:oak_fence',
    'fill 2 71 28 3 71 28 minecraft:oak_fence',
    'fill -3 71 36 -2 71 36 minecraft:oak_fence',
    'fill 2 71 36 3 71 36 minecraft:oak_fence',
    'fill -4 71 29 -4 71 30 minecraft:oak_fence',
    'fill -4 71 34 -4 71 35 minecraft:oak_fence',
    'fill 4 71 29 4 71 30 minecraft:oak_fence',
    'fill 4 71 34 4 71 35 minecraft:oak_fence',
    'setblock -3 71 29 minecraft:oak_fence',
    'setblock -3 72 29 minecraft:lantern',
    'setblock 3 71 29 minecraft:oak_fence',
    'setblock 3 72 29 minecraft:lantern',
    'setblock -3 71 35 minecraft:oak_fence',
    'setblock -3 72 35 minecraft:lantern',
    'setblock 3 71 35 minecraft:oak_fence',
    'setblock 3 72 35 minecraft:lantern',
    'fill -1 71 28 1 72 28 minecraft:oak_planks',
    'setblock -1 73 28 minecraft:oak_slab[type=bottom]',
    'setblock 0 73 28 minecraft:oak_slab[type=bottom]',
    'setblock 1 73 28 minecraft:oak_slab[type=bottom]',
    'setblock -2 71 35 minecraft:oak_stairs[facing=south]',
    'setblock 2 71 35 minecraft:oak_stairs[facing=south]',
    'setblock -3 71 34 minecraft:crafting_table',
    'setblock 3 71 34 minecraft:campfire[lit=true]',
    'setblock 0 71 29 minecraft:chest[facing=south]{CustomName:\'{"text":"Bau Comunitario"}\',Items:[{Slot:0b,id:"minecraft:bread",Count:32b},{Slot:1b,id:"minecraft:cooked_beef",Count:16b},{Slot:2b,id:"minecraft:torch",Count:64b},{Slot:3b,id:"minecraft:oak_boat",Count:4b},{Slot:4b,id:"minecraft:white_bed",Count:4b},{Slot:5b,id:"minecraft:stone_pickaxe",Count:1b},{Slot:6b,id:"minecraft:stone_axe",Count:1b},{Slot:7b,id:"camera:camera",Count:2b}]}',
    'setblock -1 72 29 minecraft:oak_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"black",messages:[\'{"text":"CRAFT DAS FERIAS","bold":true,"color":"dark_green"}\',\'{"text":"Guia: /trigger guia"}\',\'{"text":"Voz: V | /skin set"}\',\'{"text":"TP: /tpa e /home"}\']}}',
    'setblock 0 72 29 minecraft:oak_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"black",messages:[\'{"text":"== METAS SERVER ==","bold":true,"color":"gold"}\',\'{"text":"1. Boss Cataclysm"}\',\'{"text":"2. Twilight Forest"}\',\'{"text":"3. Mowzie\\\\u0027s Mobs"}\']}}',
    'setblock 1 72 29 minecraft:oak_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"black",messages:[\'{"text":"== META FINAL ==","bold":true,"color":"dark_purple"}\',\'{"text":"- Allthemodium"}\',\'{"text":"- Primeira ATM Star"}\',\'{"text":"<- Waystone | Treino ->"}\']}}',
    'setblock -2 71 30 waystones:waystone[facing=south,half=lower]',
    'setblock -2 72 30 waystones:waystone[facing=south,half=upper]',
    'kill @e[type=dummmmmmy:target_dummy,tag=craft_praca_dummy]',
    'summon dummmmmmy:target_dummy 2.5 71 30.5 {Tags:["craft_praca_dummy"],PersistenceRequired:1b,CustomName:\'{"text":"Boneco de Treino"}\',CustomNameVisible:1b,Rotation:[0.0f,0.0f]}',
    'setworldspawn 0 71 32',
    'gamerule spawnRadius 2',
    'forceload remove -16 16 16 48',
    'tellraw @a [{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Praca de Spawn construida em (0, 71, 32)!","color":"green"}]'
  ];
  return cmds.map((c) => `execute in minecraft:overworld run ${c}`).join('\n') + '\n';
}

/**
 * Generates the datapack source files under `srcDir` and packages `zipOutPath`.
 *
 * @param {object} [opts]
 * @param {string} [opts.srcDir]
 * @param {string} [opts.zipOutPath]
 */
export function buildDatapack({
  srcDir = path.join(__dirname, 'datapack'),
  zipOutPath = path.join(__dirname, 'out', 'craft_das_ferias_guia.zip')
} = {}) {
  const AdmZip = loadAdmZip();
  const files = {
    'pack.mcmeta': JSON.stringify(
      {
        pack: {
          pack_format: 15,
          description: 'Guia inicial do servidor Craft das Ferias (ATM 9 No Frills)'
        }
      },
      null,
      2
    ) + '\n',
    'data/minecraft/tags/functions/load.json': JSON.stringify({ values: ['craft_guia:load'] }, null, 2) + '\n',
    'data/minecraft/tags/functions/tick.json': JSON.stringify({ values: ['craft_guia:tick'] }, null, 2) + '\n',
    'data/craft_guia/functions/load.mcfunction':
      'scoreboard objectives add guia trigger\nscoreboard players enable @a guia\n',
    'data/craft_guia/functions/tick.mcfunction':
      'execute as @a[tag=!craft_guia_v1] run function craft_guia:dar_primeira_vez\n' +
      'execute as @a[scores={guia=1..}] run function craft_guia:dar_trigger\n',
    'data/craft_guia/functions/dar_primeira_vez.mcfunction':
      'tag @s add craft_guia_v1\n' +
      'scoreboard players enable @s guia\n' +
      'function craft_guia:entregar_livro\n' +
      'tellraw @s ["",{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Voce recebeu o ","color":"gray"},{"text":"Guia do Servidor","color":"green","bold":true},{"text":"! Se perder, digite ","color":"gray"},{"text":"/trigger guia","color":"aqua","underlined":true,"clickEvent":{"action":"suggest_command","value":"/trigger guia"},"hoverEvent":{"action":"show_text","contents":"Clique para preencher /trigger guia"}},{"text":" no chat.","color":"gray"}]\n',
    'data/craft_guia/functions/dar_trigger.mcfunction':
      'scoreboard players set @s guia 0\n' +
      'scoreboard players enable @s guia\n' +
      'function craft_guia:entregar_livro\n',
    'data/craft_guia/functions/entregar_livro.mcfunction': `${buildGiveBookCommand()}\n`,
    'data/craft_guia/functions/construir_praca.mcfunction': buildSpawnPlazaMcfunction()
  };

  for (const [relPath, content] of Object.entries(files)) {
    const absPath = path.join(srcDir, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, 'utf8');
  }

  fs.mkdirSync(path.dirname(zipOutPath), { recursive: true });
  const zip = new AdmZip();
  for (const [relPath, content] of Object.entries(files)) {
    zip.addFile(relPath, Buffer.from(content, 'utf8'));
  }
  zip.writeZip(zipOutPath);

  return { srcDir, zipOutPath, pageCount: createGuidePages().length, fileCount: Object.keys(files).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = buildDatapack();
  console.log(
    `Datapack gerado em ${result.zipOutPath} (${result.pageCount} páginas, ${result.fileCount} arquivos).`
  );
}
