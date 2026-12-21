#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  escapeSnbtSingleQuoted,
  buildSpawnPlazaMcfunction,
  buildCleanupOldPlazaMcfunction
} from './spawn-plaza.mjs';

export { escapeSnbtSingleQuoted, buildSpawnPlazaMcfunction, buildCleanupOldPlazaMcfunction };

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
      linkPage('1. Passos / 2. Voz\n', 2),
      linkPage('2. Voz no Jogo\n', 3),
      linkPage('3. Sua Skin (/skin)\n', 4),
      linkPage('4. Base / 5. Cmds\n', 5),
      linkPage('6. Morte & Mochila\n', 7),
      linkPage('7. JEI, Mapa, Loot\n', 8),
      linkPage('8. Mundo & Chefes\n', 9),
      linkPage('9. Hyperbox / SFM\n', 10),
      linkPage('10. Sabor ATM 10\n', 11),
      linkPage('13. Progressao/Fim', 14)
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
      cmdLink('/skin set mojang\n', '/skin set mojang '),
      txt('(nick conta original)\n', { color: 'dark_gray' }),
      cmdLink('/skin set web URL\n', '/skin set web classic ""'),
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
      txt('8. Mundo & Chefes\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Dungeons: ', { color: 'dark_aqua', bold: true }),
      txt("YUNG's, Dungeons Arise e Moog's!\n", { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Aether: ', { color: 'dark_aqua', bold: true }),
      txt('portal de Glowstone + agua!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Chefes: ', { color: 'dark_red', bold: true }),
      txt("Dragoes, Mowzie's, BOMD e Cataclysm!", { color: 'dark_gray' })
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

    // Page 11: ATM 10 Flavor (Relics, Malum, SecurityCraft, Rechiseled, MFFS)
    [
      txt('10. Sabor ATM 10\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Relics + Artifacts: ', { color: 'black', bold: true }),
      txt('itens RPG com skills!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('SecurityCraft: ', { color: 'black', bold: true }),
      txt('cofres e portas com senha!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Rechiseled & MekCover: ', { color: 'black', bold: true }),
      txt('blocos e capas p/ cabos!', { color: 'dark_gray' })
    ],

    // Page 12: Magic, Fauna & Extras
    [
      txt('11. Magia & Fauna\n', { color: 'dark_green', bold: true }),
      txt('• ', { color: 'gold' }),
      txt('Malum / Ars+ / Theurgy: ', { color: 'black', bold: true }),
      txt('almas, magias e alquimia.\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt("Alex's Mobs: ", { color: 'black', bold: true }),
      txt('dezenas de animais novos!\n', { color: 'dark_gray' }),
      txt('• ', { color: 'gold' }),
      txt('Easy Piglins & Dummy: ', { color: 'black', bold: true }),
      txt('trocas e boneco de DPS!', { color: 'dark_gray' })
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
    'data/craft_guia/functions/construir_praca.mcfunction': buildSpawnPlazaMcfunction(),
    'data/craft_guia/functions/limpar_praca_antiga.mcfunction': buildCleanupOldPlazaMcfunction()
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
