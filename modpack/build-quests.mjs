#!/usr/bin/env node
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OVERRIDES_DIR = path.join(__dirname, 'overrides');
const QUESTS_OUT = path.join(OVERRIDES_DIR, 'config', 'ftbquests', 'quests');
const CHAPTERS_OUT = path.join(QUESTS_OUT, 'chapters');
const QUESTPICS_OUT = path.join(OVERRIDES_DIR, 'kubejs', 'assets', 'atm', 'textures', 'questpics');

const ATM10_QUESTS = process.env.ATM10_QUESTS
  || '/mnt/c/Users/DarkOS/AppData/Roaming/PrismLauncher/instances/All the Mods 10 - ATM10/minecraft/config/ftbquests/quests';
const ATM10_QUESTPICS = process.env.ATM10_QUESTPICS
  || '/mnt/c/Users/DarkOS/AppData/Roaming/PrismLauncher/instances/All the Mods 10 - ATM10/minecraft/kubejs/assets/atm/textures/questpics';
const ATM9_QUESTS = process.env.ATM9_QUESTS
  || '/mnt/c/Users/DarkOS/AppData/Roaming/PrismLauncher/instances/All the Mods 9 - No Frills/minecraft/config/ftbquests/quests';

const GROUP_ID = '7F4E9D2C1B8A6035';

const TABLES = {
  common: '487623848494439020L',
  uncommon: '4196188979167302596L',
  rare: '5564196992594175882L',
  epic: '7025454341029952768L',
  legendary: '7175652334583451871L',
  mythic: '5196609362437981520L',
};

const ENTITY_FACE_FALLBACK = {
  'iceandfire:amphithere': 'iceandfire:amphithere_feather',
  'iceandfire:cockatrice': 'iceandfire:cockatrice_skull',
  'iceandfire:cyclops': 'iceandfire:cyclops_eye',
  'iceandfire:ghost': 'iceandfire:ectoplasm',
  'iceandfire:gorgon': 'iceandfire:gorgon_head',
  'iceandfire:hippocampus': 'iceandfire:hippocampus_slapper',
  'iceandfire:hippogryph': 'iceandfire:hippogryph_skull',
  'iceandfire:hydra': 'iceandfire:hydra_heart',
  'iceandfire:pixie': 'iceandfire:pixie_dust',
  'iceandfire:sea_serpent': 'iceandfire:sea_serpent_fang',
  'iceandfire:siren': 'iceandfire:siren_tear',
  'iceandfire:stymphalian_bird': 'iceandfire:stymphalian_bird_feather',
};

const IAF_STRUCT_TO_CHECKMARK = {
  'iceandfire:siren_island': 'Visitar Ilha das Sereias',
  'iceandfire:hydra_cave': 'Encontrar Caverna da Hidra',
  'iceandfire:cyclops_cave': 'Encontrar Caverna do Ciclope',
  'iceandfire:pixie_village': 'Encontrar Vilarejo de Fadas',
  'iceandfire:fire_dragon_roost': 'Encontrar Ninho de Dragão de Fogo',
  'iceandfire:ice_dragon_roost': 'Encontrar Ninho de Dragão de Gelo',
  'iceandfire:lightning_dragon_roost': 'Encontrar Ninho de Dragão de Raio',
  'iceandfire:fire_dragon_cave': 'Encontrar Caverna de Dragão de Fogo',
  'iceandfire:ice_dragon_cave': 'Encontrar Caverna de Dragão de Gelo',
  'iceandfire:lightning_dragon_cave': 'Encontrar Caverna de Dragão Relâmpago',
};

const THEURGY_PRUNED_IDS = new Set([
  '16B88F46021E956D',
  '49D1B01E07ABA471',
  '20C3AADEE2D4800D',
  '48EE6C807C1668D4',
  '54F0C5C48CFC94D0',
  '393DA9C9D808A851',
]);

function collectAtm9HexIds() {
  const used = new Set();
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.name.endsWith('.snbt')) {
        const txt = fs.readFileSync(p, 'utf8');
        for (const m of txt.matchAll(/\bid:\s*"([0-9A-F]{16})"/g)) used.add(m[1]);
      }
    }
  }
  walk(ATM9_QUESTS);
  return used;
}

class IdAllocator {
  constructor(existingIds) {
    this.used = new Set(existingIds);
  }
  alloc(seed) {
    let n = 0;
    while (true) {
      const hex = createHash('sha256')
        .update(`${seed}:${n}`)
        .digest('hex')
        .slice(0, 16)
        .toUpperCase();
      // Ensure top bit is 0 so signed int64 stays positive if ever converted
      const safe = (parseInt(hex[0], 16) & 0x7).toString(16).toUpperCase() + hex.slice(1);
      if (!this.used.has(safe)) {
        this.used.add(safe);
        return safe;
      }
      n++;
    }
  }
}

function escapeSnbt(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n');
}

/**
 * Parse ATM10 lang/pt_br/chapters/<name>.snbt_merged into a flat Map of dotted keys -> raw SNBT value text.
 * Supports string values `"..."` and string arrays `[\n\t\t"..."\n\t]`.
 */
function parseLangMerged(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const map = new Map();
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const mSingle = line.match(/^\t([a-z]+\.[0-9A-F]{16}\.[a-z_]+):\s*("(?:[^"\\]|\\.)*")\s*$/);
    if (mSingle) {
      map.set(mSingle[1], { type: 'string', raw: mSingle[2] });
      i++;
      continue;
    }
    const mArr = line.match(/^\t([a-z]+\.[0-9A-F]{16}\.[a-z_]+):\s*\[\s*$/);
    if (mArr) {
      const arrLines = ['['];
      i++;
      while (i < lines.length && !/^\t\]\s*$/.test(lines[i])) {
        arrLines.push(lines[i]);
        i++;
      }
      arrLines.push(']');
      map.set(mArr[1], { type: 'array', lines: arrLines });
      i++;
      continue;
    }
    i++;
  }
  return map;
}

/**
 * Convert an ATM10 ftbfiltersystem:smart_filter filter string into ATM9 1.20.1 itemfilters SNBT object lines.
 */
function convertSmartFilter(filterStr, indent) {
  const inner = indent + '\t';
  const inner2 = inner + '\t';
  const tagMatch = filterStr.match(/item_tag\(([^)]+)\)/);
  if (tagMatch && !filterStr.includes('item(')) {
    const tagVal = tagMatch[1].replace(/^c:/, 'forge:');
    return [
      `${indent}item: {`,
      `${inner}Count: 1`,
      `${inner}id: "itemfilters:tag"`,
      `${inner}tag: {`,
      `${inner2}value: "${tagVal}"`,
      `${inner}}`,
      `${indent}}`,
    ];
  }
  const items = [...filterStr.matchAll(/item\(([^)]+)\)/g)].map((m) =>
    m[1].replace('iceandfire:dragonscale_amethyst', 'iceandfire:dragonscale_amythest')
      .replace('iceandfire:dragonegg_amethyst', 'iceandfire:dragonegg_amythest')
  );
  if (items.length === 1) {
    return [
      `${indent}item: {`,
      `${inner}Count: 1`,
      `${inner}id: "${items[0]}"`,
      `${indent}}`,
    ];
  }
  const lines = [
    `${indent}item: {`,
    `${inner}Count: 1`,
    `${inner}id: "itemfilters:or"`,
    `${inner}tag: {`,
    `${inner2}items: [`,
    ...items.map((id) => `${inner2}\t{ Count: 1b, id: "${id}" }`),
    `${inner2}]`,
    `${inner}}`,
    `${indent}}`,
  ];
  return lines;
}

/**
 * Given balanced `{ ... }` item/icon object block text containing `components: { ... }`,
 * convert it into valid 1.20.1 SNBT syntax.
 */
function convertItemObject(blockText, indent) {
  const inner = indent + '\t';
  const smartM = blockText.match(/"ftbfiltersystem:filter":\s*"([^"]+)"/);
  if (smartM) {
    return convertSmartFilter(smartM[1], indent).join('\n').replace(/^(\s*)item:/, '$1item:');
  }

  const countM = blockText.match(/\bcount:\s*(\d+)/);
  const count = countM ? countM[1] : '1';
  const idM = blockText.match(/\bid:\s*"([^"]+)"/);
  const itemId = idM ? idM[1] : '';

  const faceM = blockText.match(/"ftbquests:entity_face":\s*"([^"]+)"/);
  if (faceM) {
    const fallback = ENTITY_FACE_FALLBACK[faceM[1]] || 'iceandfire:bestiary';
    return `${indent}icon: "${fallback}"`;
  }

  const potM = blockText.match(/potion:\s*"([^"]+)"/);
  if (potM) {
    const tagParts = itemId === 'apotheosis:potion_charm' ? `Damage: 0, Potion: "${potM[1]}"` : `Potion: "${potM[1]}"`;
    return [
      `${indent}item: {`,
      `${inner}Count: ${count}`,
      `${inner}id: "${itemId}"`,
      `${inner}tag: { ${tagParts} }`,
      `${indent}}`,
    ].join('\n');
  }

  const enchBlockM = blockText.match(/"minecraft:stored_enchantments":\s*\{\s*levels:\s*\{([\s\S]*?)\}\s*\}/);
  if (enchBlockM) {
    const enchs = [...enchBlockM[1].matchAll(/"([^"]+)":\s*(\d+)/g)].map(
      (m) => `{ id: "${m[1]}", lvl: ${m[2]}s }`
    );
    return [
      `${indent}item: {`,
      `${inner}Count: ${count}`,
      `${inner}id: "${itemId}"`,
      `${inner}tag: { StoredEnchantments: [${enchs.join(', ')}] }`,
      `${indent}}`,
    ].join('\n');
  }

  if (blockText.includes('"minecraft:custom_name"') && itemId === 'minecraft:painting') {
    return [
      `${indent}item: {`,
      `${inner}Count: ${count}`,
      `${inner}id: "minecraft:painting"`,
      `${inner}tag: { EntityTag: { variant: "supplementaries:bombs" }, display: { Name: '{"text":"Nuke the Whales"}' } }`,
      `${indent}}`,
    ].join('\n');
  }

  // Fallback: strip components cleanly (e.g. theurgy:divination_linked_block)
  return [
    `${indent}item: {`,
    `${inner}Count: ${count}`,
    `${inner}id: "${itemId}"`,
    `${indent}}`,
  ].join('\n');
}

function findMatchingBrace(str, openIdx) {
  let depth = 0;
  let inStr = false;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (ch === '"' && str[i - 1] !== '\\') inStr = !inStr;
    if (inStr) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Port an ATM10 chapter (aether, ice__fire, theurgy) to ATM9 1.20.1 SNBT with inline PT-BR strings.
 */
function portAtm10Chapter(name, options) {
  const { title, orderIndex, prunedQuestIds = new Set(), rewardTableMap = {} } = options;
  let text = fs.readFileSync(path.join(ATM10_QUESTS, 'chapters', `${name}.snbt`), 'utf8');
  const lang = parseLangMerged(path.join(ATM10_QUESTS, 'lang', 'pt_br', 'chapters', `${name}.snbt_merged`));

  // Normalize CRLF -> LF and strip unused 1.21-only click_action before brace parsing
  text = text.replace(/\r\n/g, '\n').replace(/^\t+click_action:\s*"[^"]*"\n/gm, '');

  const questsMarker = '\tquests: [';
  const qStartIdx = text.indexOf(questsMarker);
  const qBracketStart = text.indexOf('[', qStartIdx);
  let qDepth = 0;
  let inQStr = false;
  let qBracketEnd = -1;
  for (let i = qBracketStart; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== '\\') inQStr = !inQStr;
    if (inQStr) continue;
    if (ch === '[') qDepth++;
    else if (ch === ']') {
      qDepth--;
      if (qDepth === 0) {
        qBracketEnd = i;
        break;
      }
    }
  }
  if (qBracketEnd === -1) throw new Error(`Unmatched quests [ in ${name}`);

  const questsBody = text.slice(qBracketStart + 1, qBracketEnd);
  const questBlocks = [];
  let pos = 0;
  while (pos < questsBody.length) {
    const open = questsBody.indexOf('{', pos);
    if (open === -1) break;
    const end = findMatchingBrace(questsBody, open);
    if (end === -1) throw new Error(`Unmatched quest brace in ${name} at ${open}`);
    let qBlock = questsBody.slice(open, end + 1);
    pos = end + 1;

    const qIdM = qBlock.match(/\n\t\t\tid:\s*"([0-9A-F]{16})"/);
    if (!qIdM) {
      questBlocks.push(qBlock);
      continue;
    }
    const qid = qIdM[1];
    if (prunedQuestIds.has(qid)) continue;

    // Replace `item: { ... }` / `icon: { ... }` with `components:` + simplify simple `icon: { id: "X" }` + fix `Count:` inside `item: { ... }`
    let qOut = '';
    let qi = 0;
    const keyRe = /(\t+)(item|icon):\s*\{/g;
    while (true) {
      keyRe.lastIndex = qi;
      const km = keyRe.exec(qBlock);
      if (!km) {
        qOut += qBlock.slice(qi);
        break;
      }
      const bStart = km.index + km[0].length - 1;
      const bEnd = findMatchingBrace(qBlock, bStart);
      const obj = qBlock.slice(km.index, bEnd + 1);
      if (obj.includes('components:')) {
        qOut += qBlock.slice(qi, km.index) + convertItemObject(obj, km[1]);
        qi = bEnd + 1;
      } else {
        const simpleIcon = km[2] === 'icon' && /^\t+icon:\s*\{\s*id:\s*"([^"]+)"\s*\}$/.exec(obj);
        if (simpleIcon) {
          qOut += qBlock.slice(qi, km.index) + `${km[1]}icon: "${simpleIcon[1]}"`;
          qi = bEnd + 1;
        } else if (km[2] === 'item') {
          const fixedObj = obj.replace(/\bcount:\s*(\d+)/g, 'Count: $1');
          qOut += qBlock.slice(qi, km.index) + fixedObj;
          qi = bEnd + 1;
        } else {
          qOut += qBlock.slice(qi, bStart + 1);
          qi = bStart + 1;
        }
      }
    }
    qBlock = qOut;

    // Process tasks: [...] using brace matching so nested `{ }` never break task parsing
    const tMarker = qBlock.match(/\n(\t+)tasks:\s*\[/);
    if (tMarker) {
      const tStart = qBlock.indexOf('[', tMarker.index);
      let td = 0, ts = false, tEnd = -1;
      for (let i = tStart; i < qBlock.length; i++) {
        const ch = qBlock[i];
        if (ch === '"' && qBlock[i - 1] !== '\\') ts = !ts;
        if (ts) continue;
        if (ch === '[') td++;
        else if (ch === ']') {
          td--;
          if (td === 0) { tEnd = i; break; }
        }
      }
      if (tEnd !== -1) {
        const tBody = qBlock.slice(tStart + 1, tEnd);
        const taskItems = [];
        let tp = 0;
        while (tp < tBody.length) {
          const to = tBody.indexOf('{', tp);
          if (to === -1) break;
          const te = findMatchingBrace(tBody, to);
          let tObj = tBody.slice(to, te + 1);
          tp = te + 1;
          const tidM = tObj.match(/\bid:\s*"([0-9A-F]{16})"/);
          if (tidM) {
            const tid = tidM[1];
            const structM = tObj.match(/\bstructure:\s*"([^"]+)"/);
            if (structM && IAF_STRUCT_TO_CHECKMARK[structM[1]]) {
              const tInd = '\t\t\t\t';
              tObj = `{\n${tInd}\tid: "${tid}"\n${tInd}\ttitle: "${escapeSnbt(IAF_STRUCT_TO_CHECKMARK[structM[1]])}"\n${tInd}\ttype: "checkmark"\n${tInd}}`;
            } else {
              const langTitle = lang.get(`task.${tid}.title`);
              if (langTitle && langTitle.raw !== '"TodosOsDireitosReservados"' && !/\btitle:/.test(tObj)) {
                tObj = tObj.replace(/\n(\t+)\}$/, `\n$1\ttitle: ${langTitle.raw}\n$1}`);
              }
            }
          }
          taskItems.push(tObj);
        }
        const rebuiltTasks = taskItems.length === 1
          ? `[${taskItems[0]}]`
          : `[\n${taskItems.map((x) => `\t\t\t\t${x}`).join('\n')}\n\t\t\t]`;
        qBlock = qBlock.slice(0, tStart) + rebuiltTasks + qBlock.slice(tEnd + 1);
      }
    }

    // Inline PT-BR description, subtitle, title onto this quest
    const extras = [];
    const desc = lang.get(`quest.${qid}.quest_desc`);
    if (desc && !/\bdescription:/.test(qBlock)) {
      if (desc.type === 'string') {
        extras.push(`\t\t\tdescription: [${desc.raw}]`);
      } else {
        extras.push(`\t\t\tdescription: [\n${desc.lines.slice(1, -1).map((l) => `\t\t\t${l}`).join('\n')}\n\t\t\t]`);
      }
    }
    const sub = lang.get(`quest.${qid}.quest_subtitle`);
    if (sub && !/\bsubtitle:/.test(qBlock)) {
      extras.push(`\t\t\tsubtitle: ${sub.raw}`);
    }
    const qTitle = lang.get(`quest.${qid}.title`);
    if (qTitle && !/\btitle:/.test(qBlock)) {
      extras.push(`\t\t\ttitle: ${qTitle.raw}`);
    }
    if (extras.length > 0) {
      qBlock = qBlock.replace(/\n\t\t\}$/, '\n' + extras.join('\n') + '\n\t\t}');
    }
    questBlocks.push(qBlock);
  }

  text = text.slice(0, qBracketStart + 1) + '\n' + questBlocks.map((b) => `\t\t${b}`).join('\n') + '\n\t' + text.slice(qBracketEnd);

  // Clean remaining 1.21-specific IDs/tags/table_ids and update chapter header
  text = text
    .replace(/iceandfire:dragonscale_amethyst/g, 'iceandfire:dragonscale_amythest')
    .replace(/iceandfire:dragonegg_amethyst/g, 'iceandfire:dragonegg_amythest')
    .replace(/#c:is_ocean/g, '#minecraft:is_ocean')
    .replace(/\btable_id:\s*([0-9-]+L?)/g, (m, tid) => `table_id: ${rewardTableMap[tid] || tid}`)
    .replace(/\bgroup:\s*"[0-9A-F]{16}"/, `group: "${GROUP_ID}"`);

  if (!/\n\torder_index:/.test(text)) {
    text = text.replace(/\n\tid:\s*"[0-9A-F]{16}"/, `$&\n\torder_index: ${orderIndex}`);
  }
  if (!/\n\ttitle:/.test(text)) {
    text = text.replace(/\n\tquests:\s*\[/, `\n\ttitle: "${escapeSnbt(title)}"\n\tquests: [`);
  }

  return text;
}

/**
 * Helper to build SNBT quest blocks cleanly with collision-free 16-hex IDs.
 */
function buildChapterHelpers(alloc) {
  function itemRef(item) {
    if (typeof item === 'string') return `"${item}"`;
    if (item.tag) {
      return `{\n\t\t\t\t\tCount: ${item.count || 1}\n\t\t\t\t\tid: "${item.id}"\n\t\t\t\t\ttag: ${item.tag}\n\t\t\t\t}`;
    }
    return `{ Count: ${item.count || 1}, id: "${item.id}" }`;
  }

  function makeQuest(key, spec) {
    const qid = alloc.alloc(`quest:${key}`);
    const lines = ['\t\t{'];
    if (spec.dependencies?.length) {
      if (spec.dependencies.length === 1) {
        lines.push(`\t\t\tdependencies: ["${spec.dependencies[0]}"]`);
      } else {
        lines.push('\t\t\tdependencies: [');
        for (const d of spec.dependencies) lines.push(`\t\t\t\t"${d}"`);
        lines.push('\t\t\t]');
      }
    }
    if (spec.description?.length) {
      if (spec.description.length === 1) {
        lines.push(`\t\t\tdescription: ["${escapeSnbt(spec.description[0])}"]`);
      } else {
        lines.push('\t\t\tdescription: [');
        for (const d of spec.description) lines.push(`\t\t\t\t"${escapeSnbt(d)}"`);
        lines.push('\t\t\t]');
      }
    }
    if (spec.hideLines) lines.push('\t\t\thide_dependency_lines: true');
    if (spec.icon) lines.push(`\t\t\ticon: "${spec.icon}"`);
    lines.push(`\t\t\tid: "${qid}"`);
    if (spec.optional) lines.push('\t\t\toptional: true');

    if (spec.rewards?.length) {
      lines.push('\t\t\trewards: [');
      spec.rewards.forEach((r, i) => {
        const rid = alloc.alloc(`rew:${key}:${i}`);
        lines.push('\t\t\t\t{');
        if (r.type === 'xp') {
          lines.push(`\t\t\t\t\tid: "${rid}"`);
          lines.push('\t\t\t\t\ttype: "xp"');
          lines.push(`\t\t\t\t\txp: ${r.xp}`);
        } else if (r.type === 'xp_levels') {
          lines.push(`\t\t\t\t\tid: "${rid}"`);
          lines.push('\t\t\t\t\ttype: "xp_levels"');
          lines.push(`\t\t\t\t\txp_levels: ${r.levels}`);
        } else if (r.type === 'loot') {
          lines.push('\t\t\t\t\texclude_from_claim_all: true');
          lines.push(`\t\t\t\t\tid: "${rid}"`);
          lines.push(`\t\t\t\t\ttable_id: ${r.table}`);
          lines.push('\t\t\t\t\ttype: "loot"');
        } else {
          if (r.count && r.count > 1) lines.push(`\t\t\t\t\tcount: ${r.count}`);
          lines.push(`\t\t\t\t\tid: "${rid}"`);
          lines.push(`\t\t\t\t\titem: "${r.id}"`);
          lines.push('\t\t\t\t\ttype: "item"');
        }
        lines.push('\t\t\t\t}');
      });
      lines.push('\t\t\t]');
    }

    if (spec.shape) lines.push(`\t\t\tshape: "${spec.shape}"`);
    if (spec.size) lines.push(`\t\t\tsize: ${spec.size.toFixed(1)}d`);
    if (spec.subtitle) lines.push(`\t\t\tsubtitle: "${escapeSnbt(spec.subtitle)}"`);

    lines.push('\t\t\ttasks: [');
    spec.tasks.forEach((t, i) => {
      const tid = alloc.alloc(`task:${key}:${i}`);
      lines.push('\t\t\t\t{');
      if (t.type === 'checkmark') {
        lines.push(`\t\t\t\t\tid: "${tid}"`);
        if (t.title) lines.push(`\t\t\t\t\ttitle: "${escapeSnbt(t.title)}"`);
        lines.push('\t\t\t\t\ttype: "checkmark"');
      } else if (t.type === 'dimension') {
        lines.push(`\t\t\t\t\tdimension: "${t.dimension}"`);
        lines.push(`\t\t\t\t\tid: "${tid}"`);
        if (t.title) lines.push(`\t\t\t\t\ttitle: "${escapeSnbt(t.title)}"`);
        lines.push('\t\t\t\t\ttype: "dimension"');
      } else if (t.type === 'advancement') {
        lines.push(`\t\t\t\t\tadvancement: "${t.advancement}"`);
        lines.push('\t\t\t\t\tcriterion: ""');
        lines.push(`\t\t\t\t\tid: "${tid}"`);
        if (t.title) lines.push(`\t\t\t\t\ttitle: "${escapeSnbt(t.title)}"`);
        lines.push('\t\t\t\t\ttype: "advancement"');
      } else if (t.type === 'structure') {
        lines.push(`\t\t\t\t\tid: "${tid}"`);
        lines.push(`\t\t\t\t\tstructure: "${t.structure}"`);
        if (t.title) lines.push(`\t\t\t\t\ttitle: "${escapeSnbt(t.title)}"`);
        lines.push('\t\t\t\t\ttype: "structure"');
      } else if (t.type === 'kill') {
        lines.push(`\t\t\t\t\tentity: "${t.entity}"`);
        lines.push(`\t\t\t\t\tid: "${tid}"`);
        if (t.title) lines.push(`\t\t\t\t\ttitle: "${escapeSnbt(t.title)}"`);
        lines.push('\t\t\t\t\ttype: "kill"');
        lines.push(`\t\t\t\t\tvalue: ${t.value || 1}L`);
      } else {
        if (t.count && t.count > 1) lines.push(`\t\t\t\t\tcount: ${t.count}L`);
        lines.push(`\t\t\t\t\tid: "${tid}"`);
        lines.push(`\t\t\t\t\titem: ${itemRef(t.item)}`);
        if (t.title) lines.push(`\t\t\t\t\ttitle: "${escapeSnbt(t.title)}"`);
        lines.push('\t\t\t\t\ttype: "item"');
      }
      lines.push('\t\t\t\t}');
    });
    lines.push('\t\t\t]');

    lines.push(`\t\t\ttitle: "${escapeSnbt(spec.title)}"`);
    lines.push(`\t\t\tx: ${spec.x.toFixed(1)}d`);
    lines.push(`\t\t\ty: ${spec.y.toFixed(1)}d`);
    lines.push('\t\t}');
    return { qid, snbt: lines.join('\n') };
  }

  return { makeQuest };
}

/**
 * Build Relic chapter tailored 100% to Relics 0.8.0.13 on 1.20.1,
 * using ATM10 questpics/relics art + full PT-BR descriptions.
 */
function buildRelicsChapter(alloc) {
  const { makeQuest } = buildChapterHelpers(alloc);
  const quests = [];

  const root = makeQuest('relics:root', {
    title: '&6&lRelics — Tesouros Antigos',
    subtitle: 'Artefatos únicos encontrados em baús pelo mundo!',
    description: [
      'O mod &6Relics&r adiciona quase 30 relíquias exclusivas espalhadas pelos baús do Overworld, Nether e The End.',
      '',
      'Diferente de itens comuns, cada relíquia tem habilidades ativas e passivas que evoluem usando &aExperiência de Relíquia&r e níveis no &eMenu da Mesa de Pesquisa&r (segure Shift sobre a relíquia para ver detalhes!).',
    ],
    icon: 'relics:researching_table',
    shape: 'hexagon',
    size: 1.8,
    x: 0.0,
    y: 0.0,
    tasks: [{ type: 'item', item: 'relics:researching_table', title: 'Mesa de Pesquisa de Relíquias' }],
    rewards: [
      { type: 'item', id: 'relics:relic_experience_bottle', count: 5 },
      { type: 'xp', xp: 50 },
    ],
  });
  quests.push(root.snbt);

  const hubOverworld = makeQuest('relics:overworld', {
    dependencies: [root.qid],
    title: '&aRelíquias do Overworld',
    subtitle: 'Vilas, Minas, Naufrágios, Fortalezas e Ruínas',
    description: [
      'Explore &aVilas&r, &aMinas Abandonadas&r, &aNaufrágios&r, &aRuínas Oceânicas&r e &aTemplos&r para encontrar suas primeiras relíquias!',
      '',
      'Dica: use a &eBússola do Explorador&r para achar estruturas rápido.',
    ],
    icon: 'minecraft:grass_block',
    shape: 'rsquare',
    size: 1.3,
    x: 0.0,
    y: -2.2,
    tasks: [{ type: 'dimension', dimension: 'minecraft:overworld', title: 'Visitar o Overworld' }],
    rewards: [{ type: 'item', id: 'relics:relic_experience_bottle', count: 3 }],
  });
  quests.push(hubOverworld.snbt);

  const hubNether = makeQuest('relics:nether', {
    dependencies: [root.qid],
    title: '&cRelíquias do Nether',
    subtitle: 'Fortalezas, Bastiões e Portais em Ruínas',
    description: [
      'As relíquias de fogo e combate pesado dormem nos baús de &cFortalezas do Nether&r e &6Bastiões&r.',
      '',
      'Leve resistência ao fogo antes de saquear os Bastiões!',
    ],
    icon: 'minecraft:netherrack',
    shape: 'rsquare',
    size: 1.3,
    x: -2.2,
    y: 2.0,
    tasks: [{ type: 'dimension', dimension: 'minecraft:the_nether', title: 'Explorar o Nether' }],
    rewards: [{ type: 'item', id: 'relics:relic_experience_bottle', count: 4 }],
  });
  quests.push(hubNether.snbt);

  const hubEnd = makeQuest('relics:end', {
    dependencies: [root.qid],
    title: '&dRelíquias do End',
    subtitle: 'Cidades e Navios do End',
    description: [
      'No &dThe End&r estão algumas das relíquias mais apelonas do pack: teleporte, voo turbinado, manipulação espacial e dano cósmico!',
    ],
    icon: 'minecraft:end_stone',
    shape: 'rsquare',
    size: 1.3,
    x: 2.2,
    y: 2.0,
    tasks: [{ type: 'dimension', dimension: 'minecraft:the_end', title: 'Explorar o End' }],
    rewards: [{ type: 'item', id: 'relics:relic_experience_bottle', count: 5 }],
  });
  quests.push(hubEnd.snbt);

  const xpQuest = makeQuest('relics:xp', {
    dependencies: [root.qid],
    title: '&bExperiência de Relíquia',
    subtitle: 'Evolua e aprimore suas habilidades',
    description: [
      'Cada relíquia pode ser estudada na &eResearching Table&r e evoluída até o nível máximo com pontos de experiência próprios.',
      '',
      'Quanto mais você usa uma habilidade da relíquia, mais XP ela ganha naturalmente!',
    ],
    icon: 'relics:relic_experience_bottle',
    x: 0.0,
    y: 2.2,
    tasks: [{ type: 'item', item: 'relics:relic_experience_bottle', count: 8 }],
    rewards: [{ type: 'loot', table: TABLES.uncommon }],
  });
  quests.push(xpQuest.snbt);

  const overworldRelics = [
    ['relics:aqua_walker', 'Botas Aquáticas', 'Caminhe sobre a água como se fosse gelo sólido.', -3.0, -3.5],
    ['relics:amphibian_boot', 'Bota Anfíbia', 'Nade em alta velocidade e explore oceanos sem sufocar.', -2.0, -4.2],
    ['relics:drowned_belt', 'Cinto do Afogado', 'Dispara raios subaquáticos e melhora combate na água.', -1.0, -4.6],
    ['relics:jellyfish_necklace', 'Colar de Água-viva', 'Choque elétrico em quem te atacar na água + respiração.', 0.0, -4.8],
    ['relics:hunter_belt', 'Cinto do Caçador', 'Buffa o dano e vida dos seus pets domados!', 1.0, -4.6],
    ['relics:horse_flute', 'Flauta de Cavalo', 'Guarda e invoca sua montaria de qualquer lugar.', 2.0, -4.2],
    ['relics:roller_skates', 'Patins', 'Velocidade absurda no chão e impulso em ladeiras.', 3.0, -3.5],
    ['relics:ice_skates', 'Patins de Gelo', 'Desliza no gelo em velocidade supersônica.', -3.8, -2.5],
    ['relics:ice_breaker', 'Quebra-Gelo', 'Cria ondas de choque ao cair de lugares altos.', -2.6, -2.8],
    ['relics:wool_mitten', 'Luva de Lã', 'Transforma neve em bolas congelantes mais fortes.', 2.6, -2.8],
    ['relics:solid_snowball', 'Bola de Neve Congelada', 'Projétil gelado pesado com congelamento.', 3.8, -2.5],
    ['relics:spore_sack', 'Saco de Esporos', 'Esporos tóxicos e cogumelos explosivos em área.', -1.3, -3.2],
    ['relics:leather_belt', 'Cinto de Couro', 'Adiciona slots extras de Curios na cintura.', 1.3, -3.2],
    ['relics:arrow_quiver', 'Aljava', 'Melhora arcos com flechas especiais e recarga.', 0.0, -3.4],
    ['relics:infinity_ham', 'Presunto Infinito', 'Comida infinita que regenera cargas sozinha!', 1.6, -1.5],
    ['relics:magic_mirror', 'Espelho Mágico', 'Teletransporta você de volta para seu ponto de spawn/cama!', -1.6, -1.5],
  ];
  for (const [id, name, desc, x, y] of overworldRelics) {
    quests.push(
      makeQuest(`rel:${id}`, {
        dependencies: [hubOverworld.qid],
        title: `&a${name}`,
        description: [desc],
        x,
        y,
        tasks: [{ type: 'item', item: id }],
        rewards: [
          { type: 'item', id: 'relics:relic_experience_bottle', count: 2 },
          { type: 'loot', table: TABLES.uncommon },
        ],
      }).snbt
    );
  }

  const netherRelics = [
    ['relics:blazing_flask', 'Frasco Flamejante', 'Permite planar/levitar sobre lava e usar jatos de fogo.', -4.0, 1.5],
    ['relics:magma_walker', 'Botas Magmáticas', 'Solidifica lava sob seus pés para atravessar lagos do Nether.', -4.2, 2.7],
    ['relics:bastion_ring', 'Anel do Bastião', 'Mostra bastiões próximos e pacifica Piglins!', -3.5, 3.8],
    ['relics:rage_glove', 'Luva da Fúria', 'Cada golpe consecutivo aumenta muito seu dano!', -2.5, 4.2],
    ['relics:reflection_necklace', 'Colar Reflexivo', 'Cria um escudo que reflete projéteis e dano de volta.', -1.4, 3.7],
    ['relics:holy_locket', 'Medalhão Sagrado', 'Dano extra e queimadura sagrada contra mortos-vivos.', -3.0, 0.7],
  ];
  for (const [id, name, desc, x, y] of netherRelics) {
    quests.push(
      makeQuest(`rel:${id}`, {
        dependencies: [hubNether.qid],
        title: `&c${name}`,
        description: [desc],
        x,
        y,
        tasks: [{ type: 'item', item: id }],
        rewards: [
          { type: 'item', id: 'relics:relic_experience_bottle', count: 3 },
          { type: 'loot', table: TABLES.rare },
        ],
      }).snbt
    );
  }

  const endRelics = [
    ['relics:elytra_booster', 'Potencializador de Élitros', 'Impulsiona sua Elytra usando energia recarregável sem precisar de foguetes!', 4.0, 1.5],
    ['relics:chorus_inhibitor', 'Inibidor do Coro', 'Controla exatamente para onde a Fruta do Coro teletransporta.', 4.2, 2.7],
    ['relics:enders_hand', 'Mão de Ender', 'Teleporte rápido estilo Ender Pearl + acesso remoto ao Ender Chest.', 3.5, 3.8],
    ['relics:spatial_sign', 'Selo Espacial', 'Marca uma coordenada e teletransporta de volta ao ativar!', 2.5, 4.2],
    ['relics:space_dissector', 'Dissecador Espacial', 'Dispara um disco cortante que teleporta você até onde bater!', 1.4, 3.7],
    ['relics:midnight_robe', 'Manto da Meia-Noite', 'Invisibilidade parcial nas sombras e velocidade noturna.', 3.0, 0.7],
    ['relics:shadow_glaive', 'Glaive das Sombras', 'Lâmina arremessável que ricocheteia entre vários inimigos!', 4.8, 3.5],
    ['relics:stellar_catalyst', 'Catalisador Estelar', 'Invoca estrelas cadentes sobre inimigos acertados em combate!', 4.8, 2.0],
  ];
  for (const [id, name, desc, x, y] of endRelics) {
    quests.push(
      makeQuest(`rel:${id}`, {
        dependencies: [hubEnd.qid],
        title: `&d${name}`,
        description: [desc],
        x,
        y,
        tasks: [{ type: 'item', item: id }],
        rewards: [
          { type: 'item', id: 'relics:relic_experience_bottle', count: 4 },
          { type: 'loot', table: TABLES.epic },
        ],
      }).snbt
    );
  }

  const cid = '11919EBB416B2BD0';
  return `{
\tdefault_hide_dependency_lines: false
\tdefault_quest_shape: "rsquare"
\tfilename: "relics"
\tgroup: "${GROUP_ID}"
\ticon: "relics:researching_table"
\tid: "${cid}"
\timages: [
\t\t{
\t\t\theight: 3.0d
\t\t\timage: "atm:textures/questpics/relics/relics_title.png"
\t\t\trotation: 0.0d
\t\t\twidth: 8.55d
\t\t\tx: 0.0d
\t\t\ty: -7.5d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_bastion.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: -6.5d
\t\t\ty: 2.0d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_fortress.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: -5.5d
\t\t\ty: 4.8d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_endcity.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: 6.5d
\t\t\ty: 2.0d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_endship.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: 5.5d
\t\t\ty: 4.8d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_village.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: -6.2d
\t\t\ty: -3.5d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_shipwreck.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: 6.2d
\t\t\ty: -3.5d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_mine.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: 2.8d
\t\t\ty: -6.0d
\t\t}
\t\t{
\t\t\theight: 2.0d
\t\t\timage: "atm:textures/questpics/relics/relics_chest_stronghold.png"
\t\t\trotation: 0.0d
\t\t\twidth: 3.5555555555555554d
\t\t\tx: -2.8d
\t\t\ty: -6.0d
\t\t}
\t]
\torder_index: 3
\tquests: [
${quests.join('\n')}
\t]
\ttitle: "Relics"
}
`;
}

/**
 * Build bonus PT-BR chapter covering every extra mod brought from ATM10 + Férias QoL.
 */
function buildBonusChapter(alloc) {
  const { makeQuest } = buildChapterHelpers(alloc);
  const q = [];

  // === INTRO ===
  const intro = makeQuest('bonus:intro', {
    title: '&6&lATM10 & Férias Extras',
    subtitle: 'Todos os mods extras adicionados ao servidor!',
    description: [
      'Bem-vindo ao guia de missões dos &eMods Extras&r trazidos do &bATM 10&r e personalizados para o servidor Craft das Férias!',
      '',
      'Aqui você encontra a progressão de: &dMalum&r, &cChefes (BOMD & Mowzie)&r, &aAlex\'s Mobs&r, &9Estruturas&r, &eSFM & MFFS & SecurityCraft&r, &bTempad & Easy Piglins&r, &6Rechiseled&r, &3Câmera, Correio & Manequim&r.',
    ],
    icon: 'malum:encyclopedia_arcana',
    shape: 'hexagon',
    size: 1.8,
    x: 0.0,
    y: 0.0,
    tasks: [{ type: 'dimension', dimension: 'minecraft:overworld', title: 'Bora explorar os extras!' }],
    rewards: [{ type: 'xp', xp: 50 }],
  });
  q.push(intro.snbt);

  // === LANE 1 (LEFT: MAGIA & ALMAS - MALUM) ===
  const malum1 = makeQuest('bonus:malum1', {
    dependencies: [intro.qid],
    title: '&dMalum — Enciclopédia Arcana',
    subtitle: 'Magia de Almas e espíritos',
    description: [
      'O &dMalum&r é o grande mod de magia espiritual do ATM 10! Comece craftando a &dEnciclopédia Arcana&r e uma &7Foice Bruta&r.',
      '',
      'Ao derrotar criaturas usando uma Foice, você coleta &bEspíritos&r elementais para seus rituais!',
    ],
    icon: 'malum:encyclopedia_arcana',
    x: -5.0,
    y: -1.5,
    tasks: [
      { type: 'item', item: 'malum:encyclopedia_arcana' },
      { type: 'item', item: 'malum:crude_scythe' },
    ],
    rewards: [{ type: 'loot', table: TABLES.uncommon }],
  });
  q.push(malum1.snbt);

  const malum2 = makeQuest('bonus:malum2', {
    dependencies: [malum1.qid],
    title: '&dAltar Espiritual & Espíritos',
    subtitle: 'Infusão de espíritos em itens e metais',
    description: [
      'Construa o &dAltar Espiritual&r e posicione tábuas/pedestais ao redor para realizar infusões mágicas.',
      '',
      'Use a Foice em mobs passivos para &eEspíritos Sagrados&r e em hostis para &5Espíritos Arcanos/Malignos&r.',
    ],
    icon: 'malum:spirit_altar',
    x: -6.5,
    y: -1.5,
    tasks: [
      { type: 'item', item: 'malum:spirit_altar' },
      { type: 'item', item: 'malum:arcane_spirit', count: 4 },
      { type: 'item', item: 'malum:sacred_spirit', count: 4 },
    ],
    rewards: [{ type: 'item', id: 'malum:runewood_log', count: 8 }],
  });
  q.push(malum2.snbt);

  const malum3 = makeQuest('bonus:malum3', {
    dependencies: [malum2.qid],
    title: '&dTotens & Aço Manchado de Alma',
    subtitle: 'Totens de Runewood e liga mística',
    description: [
      'Crie a &eBase de Totem de Runewood&r para conjurar ritos em área (cura, mineração, crescimento) e funda &dSoul Stained Steel&r no Altar Espiritual.',
    ],
    icon: 'malum:soul_stained_steel_ingot',
    x: -8.0,
    y: -1.5,
    tasks: [
      { type: 'item', item: 'malum:runewood_totem_base' },
      { type: 'item', item: 'malum:soul_stained_steel_ingot', count: 4 },
    ],
    rewards: [{ type: 'loot', table: TABLES.rare }],
  });
  q.push(malum3.snbt);

  const malum4 = makeQuest('bonus:malum4', {
    dependencies: [malum3.qid],
    title: '&5Poço Choroso & O Vazio',
    subtitle: 'Weeping Well e Malignant Pewter',
    description: [
      'Procure um &5Poço Choroso (Weeping Well)&r no submundo profundo! Jogando itens e espíritos dentro do poço você desbloqueia o &8Vazio&r e o &5Malignant Pewter&r.',
    ],
    icon: 'malum:void_conduit',
    shape: 'octagon',
    x: -9.5,
    y: -1.5,
    tasks: [
      { type: 'structure', structure: 'malum:weeping_well', title: 'Encontrar Weeping Well' },
      { type: 'item', item: 'malum:malignant_pewter_ingot' },
    ],
    rewards: [
      { type: 'loot', table: TABLES.epic },
      { type: 'xp_levels', levels: 3 },
    ],
  });
  q.push(malum4.snbt);

  // === LANE 2 (TOP: CHEFES & MONSTROS - BOMD, MOWZIE'S, ALEX'S, DUNGEONS) ===
  const bomdIntro = makeQuest('bonus:bomd_intro', {
    dependencies: [intro.qid],
    title: '&c&lBosses of Mass Destruction',
    subtitle: '4 Chefes épicos pelo universo',
    description: [
      'Crie &bEstrelas da Alma (Soul Stars)&r para localizar a torre do &bNight Lich&r, ou procure a &aVoid Blossom&r nas cavernas, o &cNether Gauntlet&r no Nether e o &dObsidilith&r no End!',
    ],
    icon: 'bosses_of_mass_destruction:soul_star',
    x: 0.0,
    y: -2.2,
    tasks: [{ type: 'item', item: 'bosses_of_mass_destruction:soul_star' }],
    rewards: [{ type: 'item', id: 'bosses_of_mass_destruction:brimstone_nectar' }],
  });
  q.push(bomdIntro.snbt);

  q.push(
    makeQuest('bonus:bomd_void', {
      dependencies: [bomdIntro.qid],
      title: '&aVoid Blossom',
      subtitle: 'Chefe subterrâneo de esporos',
      description: ['Encontrada em cavernas profundas (siga os Lírios do Vazio)! Dropa o &aVoid Thorn&r.'],
      icon: 'bosses_of_mass_destruction:void_thorn',
      shape: 'octagon',
      x: -2.0,
      y: -3.6,
      tasks: [{ type: 'advancement', advancement: 'bosses_of_mass_destruction:adventure/void_blossom_defeat', title: 'Derrotar Void Blossom' }],
      rewards: [{ type: 'loot', table: TABLES.rare }],
    }).snbt,
    makeQuest('bonus:bomd_lich', {
      dependencies: [bomdIntro.qid],
      title: '&bNight Lich',
      subtitle: 'Torre congelada nos biomas frios',
      description: ['Jogue uma &bSoul Star&r para achar sua torre. Derrote-o para obter &bAncient Anima&r!'],
      icon: 'bosses_of_mass_destruction:ancient_anima',
      shape: 'octagon',
      x: -0.7,
      y: -3.8,
      tasks: [{ type: 'advancement', advancement: 'bosses_of_mass_destruction:adventure/night_lich_defeat', title: 'Derrotar Night Lich' }],
      rewards: [{ type: 'loot', table: TABLES.epic }],
    }).snbt,
    makeQuest('bonus:bomd_gauntlet', {
      dependencies: [bomdIntro.qid],
      title: '&cNether Gauntlet',
      subtitle: 'Arena de obsidiana no Nether',
      description: ['Quebre o olho apenas quando abrir! Dropa &cBlazing Eye&r para o &eEarthdive Spear&r.'],
      icon: 'bosses_of_mass_destruction:blazing_eye',
      shape: 'octagon',
      x: 0.7,
      y: -3.8,
      tasks: [{ type: 'advancement', advancement: 'bosses_of_mass_destruction:nether/gauntlet_defeat', title: 'Derrotar Nether Gauntlet' }],
      rewards: [{ type: 'loot', table: TABLES.epic }],
    }).snbt,
    makeQuest('bonus:bomd_obsidilith', {
      dependencies: [bomdIntro.qid],
      title: '&dObsidilith',
      subtitle: 'Monolito nas ilhas do End',
      description: ['Destrua os cristais ao redor da arena para causar dano! Dropa &dObsidian Heart&r.'],
      icon: 'bosses_of_mass_destruction:obsidian_heart',
      shape: 'octagon',
      x: 2.0,
      y: -3.6,
      tasks: [{ type: 'advancement', advancement: 'bosses_of_mass_destruction:end/obsidilith_defeat', title: 'Derrotar Obsidilith' }],
      rewards: [
        { type: 'loot', table: TABLES.legendary },
        { type: 'xp_levels', levels: 5 },
      ],
    }).snbt
  );

  // Mowzie's Mobs
  const mowzie = makeQuest('bonus:mowzie', {
    dependencies: [intro.qid],
    title: '&6Mowzie\'s Mobs',
    subtitle: 'Guardiões únicos com animações épicas',
    description: [
      'Explore o mundo para enfrentar os chefes do &6Mowzie\'s Mobs&r: &7Ferrous Wroughtnaut&r no subsolo, &bFrostmaw&r na neve e &eUmvuthi&r nas savanas!',
    ],
    icon: 'mowziesmobs:wrought_helmet',
    x: 3.5,
    y: -2.2,
    tasks: [{ type: 'structure', structure: 'mowziesmobs:wrought_chamber', title: 'Achar Câmara do Wroughtnaut' }],
    rewards: [{ type: 'loot', table: TABLES.uncommon }],
  });
  q.push(mowzie.snbt);

  q.push(
    makeQuest('bonus:mowzie_wrought', {
      dependencies: [mowzie.qid],
      title: '&7Ferrous Wroughtnaut',
      subtitle: 'Ataque apenas pelas costas após o golpe!',
      description: ['Acerte suas costas quando o machado prender no chão para ganhar o &7Wrought Helmet&r e &7Axe of a Thousand Metals&r.'],
      icon: 'mowziesmobs:wrought_axe',
      x: 3.0,
      y: -3.7,
      tasks: [{ type: 'advancement', advancement: 'mowziesmobs:kill_ferrous_wroughtnaut', title: 'Derrotar Ferrous Wroughtnaut' }],
      rewards: [{ type: 'loot', table: TABLES.rare }],
    }).snbt,
    makeQuest('bonus:mowzie_frost', {
      dependencies: [mowzie.qid],
      title: '&bFrostmaw & Sol Visage',
      subtitle: 'Feras lendárias de gelo e sol',
      description: ['Derrote o &bFrostmaw&r na tundra gelada para conseguir o poderoso &bIce Crystal&r, ou enfrente &eUmvuthi, o Pássaro do Sol&r!'],
      icon: 'mowziesmobs:ice_crystal',
      x: 4.3,
      y: -3.7,
      tasks: [{ type: 'advancement', advancement: 'mowziesmobs:kill_frostmaw', title: 'Derrotar Frostmaw' }],
      rewards: [{ type: 'loot', table: TABLES.epic }],
    }).snbt
  );

  // Alex's Mobs
  const alexs = makeQuest('bonus:alexs', {
    dependencies: [intro.qid],
    title: '&aAlex\'s Mobs',
    subtitle: 'Mais de 80 animais e criaturas do End!',
    description: [
      'Crafte o &aAnimal Dictionary&r para consultar cada bicho, o que ele come, como domar e quais itens especiais ele dropa!',
    ],
    icon: 'alexsmobs:animal_dictionary',
    x: -3.5,
    y: -2.2,
    tasks: [{ type: 'item', item: 'alexsmobs:animal_dictionary' }],
    rewards: [{ type: 'item', id: 'alexsmobs:kangaroo_burger', count: 2 }],
  });
  q.push(alexs.snbt);

  q.push(
    makeQuest('bonus:alexs_void', {
      dependencies: [alexs.qid],
      title: '&5Void Worm & Transmutação',
      subtitle: 'O Verme Cósmico do End',
      description: [
        'Jogue uma &5Mysterious Worm&r no vazio do End para invocar o &5Void Worm&r! Seus drops criam o &dDimensional Carver&r e a &aMesa de Transmutação&r.',
      ],
      icon: 'alexsmobs:dimensional_carver',
      shape: 'octagon',
      x: -3.5,
      y: -3.7,
      tasks: [{ type: 'item', item: 'alexsmobs:dimensional_carver' }],
      rewards: [{ type: 'loot', table: TABLES.epic }],
    }).snbt
  );

  // Structures: When Dungeons Arise & Moog's
  const structs = makeQuest('bonus:structs', {
    dependencies: [intro.qid],
    title: '&9Masmorras & Estruturas Novas',
    subtitle: 'When Dungeons Arise + Moog\'s Structures (MVS/MNS/MES)',
    description: [
      'O mundo inteiro ganhou centenas de estruturas: palácios aéreos do &eDungeons Arise&r, catedrais do &aMVS&r, fortalezas do Nether (&cMNS&r) e naves gigantes do End (&dMES&r)!',
    ],
    icon: 'minecraft:compass',
    x: 0.0,
    y: -5.3,
    tasks: [{ type: 'checkmark', title: 'Entendi as novas estruturas!' }],
    rewards: [{ type: 'loot', table: TABLES.rare }],
  });
  q.push(structs.snbt);

  // === LANE 3 (RIGHT: TECH & SEGURANÇA - SFM, MFFS, SECURITYCRAFT, TEMPAD, PIGLINS, CHUNK, TESSERACT) ===
  const sfm = makeQuest('bonus:sfm', {
    dependencies: [intro.qid],
    title: '&eSuper Factory Manager (SFM)',
    subtitle: 'Logística programável de alta performance',
    description: [
      'Um dos mods favoritos do ATM 10! Conecte máquinas com &eInventory Cables&r, crie um programa no &eProgram Disk&r e use a &eLabel Gun&r para marcar seus inventários.',
      '',
      'Ideal para gerenciar dezenas de máquinas sem lag!',
    ],
    icon: 'sfm:manager',
    x: 5.0,
    y: -1.5,
    tasks: [
      { type: 'item', item: 'sfm:manager' },
      { type: 'item', item: 'sfm:cable', count: 8 },
      { type: 'item', item: 'sfm:disk' },
      { type: 'item', item: 'sfm:labelgun' },
    ],
    rewards: [
      { type: 'item', id: 'sfm:fancy_cable', count: 16 },
      { type: 'loot', table: TABLES.rare },
    ],
  });
  q.push(sfm.snbt);

  const mffs = makeQuest('bonus:mffs', {
    dependencies: [intro.qid],
    title: '&bMFFS — Campos de Força',
    subtitle: 'Escudos de energia impenetráveis para sua base',
    description: [
      'Converta energia FE em &bFortron&r com o &bCoercion Deriver&r, armazene no &bCapacitor&r e crie domos ou paredes de força com o &bProjetor&r!',
      '',
      'Dá para até expulsar invasores automaticamente com o &cBiometric Identifier&r!',
    ],
    icon: 'mffs:projector',
    x: 5.0,
    y: 0.0,
    tasks: [
      { type: 'item', item: 'mffs:coercion_deriver' },
      { type: 'item', item: 'mffs:fortron_capacitor' },
      { type: 'item', item: 'mffs:projector' },
    ],
    rewards: [
      { type: 'item', id: 'mffs:cube_mode' },
      { type: 'loot', table: TABLES.rare },
    ],
  });
  q.push(mffs.snbt);

  const mffsSec = makeQuest('bonus:mffs_sec', {
    dependencies: [mffs.qid],
    title: '&bMFFS — Controle Biométrico',
    subtitle: 'Matriz de Interdição e Cartões de Frequência',
    description: ['Proteja sua base contra estranhos permitindo só os seus amigos autorizados entrarem na área!'],
    icon: 'mffs:biometric_identifier',
    x: 6.5,
    y: 0.0,
    tasks: [
      { type: 'item', item: 'mffs:biometric_identifier' },
      { type: 'item', item: 'mffs:interdiction_matrix' },
      { type: 'item', item: 'mffs:frequency_card' },
    ],
    rewards: [{ type: 'loot', table: TABLES.epic }],
  });
  q.push(mffsSec.snbt);

  const sec = makeQuest('bonus:sec', {
    dependencies: [intro.qid],
    title: '&7SecurityCraft — Segurança Total',
    subtitle: 'Senhas, câmeras, lasers e blocos reforçados',
    description: [
      'Proteja baús e bases contra pegadinhas dos amigos usando &7Blocos Reforçados&r, &7Keypads&r, &7Scanners de Retina&r e &7Câmeras de Segurança&r!',
    ],
    icon: 'securitycraft:keypad',
    x: 5.0,
    y: 1.5,
    tasks: [
      { type: 'item', item: 'securitycraft:universal_block_modifier' },
      { type: 'item', item: 'securitycraft:keypad' },
      { type: 'item', item: 'securitycraft:reinforced_cobblestone', count: 8 },
    ],
    rewards: [
      { type: 'item', id: 'securitycraft:security_camera' },
      { type: 'item', id: 'securitycraft:camera_monitor' },
    ],
  });
  q.push(sec.snbt);

  const tempad = makeQuest('bonus:tempad', {
    dependencies: [intro.qid],
    title: '&6Tempad — Portais TVA',
    subtitle: 'Teleporte portátil para qualquer coordenada e amigo',
    description: [
      'Com o &6Tempad&r você salva localizações e abre portais estilosos da TVA entre dimensões instantaneamente! Use &eLocation Cards&r para compartilhar coordenadas.',
    ],
    icon: 'tempad:tempad',
    x: 3.5,
    y: 2.2,
    tasks: [
      { type: 'item', item: 'tempad:tempad' },
      { type: 'item', item: 'tempad:location_card' },
    ],
    rewards: [{ type: 'loot', table: TABLES.epic }],
  });
  q.push(tempad.snbt);

  const utils = makeQuest('bonus:utils', {
    dependencies: [intro.qid],
    title: '&eEasy Piglins, Tesseract & Chunk Loaders',
    subtitle: 'Automação limpa de trocas, energia sem fio e chunks',
    description: [
      '&6Easy Piglins&r: pegue Piglins no balde/mão (Shift+Click) e coloque no &6Permutador&r para automatizar trocas com ouro!',
      '&bTesseract&r: transfere itens, fluidos e energia FE através de dimensões.',
      '&aChunk Loaders&r: mantêm suas farms carregadas!',
    ],
    icon: 'tesseract:tesseract',
    x: 2.0,
    y: 2.8,
    tasks: [
      { type: 'item', item: 'easy_piglins:barterer' },
      { type: 'item', item: 'tesseract:tesseract' },
      { type: 'item', item: 'chunkloaders:basic_chunk_loader' },
    ],
    rewards: [{ type: 'loot', table: TABLES.rare }],
  });
  q.push(utils.snbt);

  // === LANE 4 (BOTTOM: CONSTRUÇÃO, SOCIAL & DECORAÇÃO) ===
  const decor = makeQuest('bonus:decor', {
    dependencies: [intro.qid],
    title: '&aRechiseled & Fachadas de Cabos',
    subtitle: 'Centenas de blocos conectados e cabos escondidos',
    description: [
      'Use o &6Cinzel do Rechiseled&r para transformar blocos comuns em dezenas de acabamentos com textura conectada!',
      'E esconda qualquer fio/tubo usando &7Cable Facades&r e &7Mekanism Covers&r!',
    ],
    icon: 'rechiseled:chisel',
    x: -2.0,
    y: 2.8,
    tasks: [
      { type: 'item', item: 'rechiseled:chisel' },
      { type: 'item', item: 'cable_facades:facade', count: 4 },
      { type: 'item', item: 'mekanismcovers:empty_cover', count: 2 },
    ],
    rewards: [{ type: 'item', id: 'cable_facades:facade_wrench' }],
  });
  q.push(decor.snbt);

  const social = makeQuest('bonus:social', {
    dependencies: [intro.qid],
    title: '&bCâmera, Correio & Manequim de Testes',
    subtitle: 'Fotos na base, cartas pros amigos e teste de DPS',
    description: [
      '&bCamera Mod&r: tire fotos do servidor e emoldure na parede com &bImage Frame&r!',
      '&6Mighty Mail&r: mande presentes e encomendas direto para a caixa de correio dos amigos.',
      '&cTarget Dummy&r: veja o dano exato (DPS) das suas armas e magias!',
    ],
    icon: 'camera:camera',
    x: 0.0,
    y: 2.8,
    tasks: [
      { type: 'item', item: 'camera:camera' },
      { type: 'item', item: 'mighty_mail:oak_mail_box' },
      { type: 'item', item: 'dummmmmmy:target_dummy' },
    ],
    rewards: [
      { type: 'item', id: 'camera:image_frame', count: 2 },
      { type: 'item', id: 'mighty_mail:package', count: 2 },
    ],
  });
  q.push(social.snbt);

  const cid = alloc.alloc('chapter:atm10_ferias_extras');
  return `{
\tdefault_hide_dependency_lines: false
\tdefault_quest_shape: "rsquare"
\tfilename: "atm10_ferias_extras"
\tgroup: "${GROUP_ID}"
\ticon: "malum:encyclopedia_arcana"
\tid: "${cid}"
\torder_index: 4
\tquests: [
${q.join('\n')}
\t]
\ttitle: "ATM10 & Férias Extras"
}
`;
}

function writeChapterGroups() {
  const src = fs.readFileSync(path.join(ATM9_QUESTS, 'chapter_groups.snbt'), 'utf8');
  const lines = src.trimEnd().split(/\r?\n/);
  // Insert new group just before closing `]` of `chapter_groups: [`
  const closeIdx = lines.findLastIndex((l) => l.trim() === ']');
  if (closeIdx === -1) throw new Error('Could not find closing ] in ATM9 chapter_groups.snbt');
  const entry = `\t\t{ id: "${GROUP_ID}", title: "ATM10 & Férias" }`;
  const outLines = [...lines.slice(0, closeIdx), entry, ...lines.slice(closeIdx)];
  fs.mkdirSync(QUESTS_OUT, { recursive: true });
  fs.writeFileSync(path.join(QUESTS_OUT, 'chapter_groups.snbt'), outLines.join('\n') + '\n', 'utf8');
}

function copyReferencedQuestpics(chaptersText) {
  fs.rmSync(QUESTPICS_OUT, { recursive: true, force: true });
  const imgs = new Set();
  for (const txt of chaptersText) {
    for (const m of txt.matchAll(/image:\s*"atm:textures\/questpics\/([^"]+)"/g)) {
      imgs.add(m[1]);
    }
  }
  let copied = 0;
  for (const rel of imgs) {
    const src = path.join(ATM10_QUESTPICS, rel);
    const dst = path.join(QUESTPICS_OUT, rel);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing questpic asset: ${src}`);
    }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    copied++;
  }
  return copied;
}

export function buildAllQuests() {
  fs.rmSync(CHAPTERS_OUT, { recursive: true, force: true });
  fs.mkdirSync(CHAPTERS_OUT, { recursive: true });

  const existingIds = collectAtm9HexIds();
  // Also reserve group ID & chapter IDs from ATM10 chapters so nothing collides
  for (const ch of ['aether', 'ice__fire', 'theurgy']) {
    const t = fs.readFileSync(path.join(ATM10_QUESTS, 'chapters', `${ch}.snbt`), 'utf8');
    for (const m of t.matchAll(/\bid:\s*"([0-9A-F]{16})"/g)) existingIds.add(m[1]);
  }
  existingIds.add(GROUP_ID);
  existingIds.add('11919EBB416B2BD0');
  const alloc = new IdAllocator(existingIds);

  const aether = portAtm10Chapter('aether', {
    title: 'The Aether',
    orderIndex: 0,
  });
  const iceAndFire = portAtm10Chapter('ice__fire', {
    title: 'Ice and Fire: Dragões',
    orderIndex: 1,
  });
  const theurgy = portAtm10Chapter('theurgy', {
    title: 'Theurgy',
    orderIndex: 2,
    prunedQuestIds: THEURGY_PRUNED_IDS,
    rewardTableMap: {
      '8505557150938645960L': TABLES.common,
    },
  });
  const relics = buildRelicsChapter(alloc);
  const bonus = buildBonusChapter(alloc);

  writeChapterGroups();
  const outputs = [
    ['aether.snbt', aether],
    ['ice__fire.snbt', iceAndFire],
    ['theurgy.snbt', theurgy],
    ['relics.snbt', relics],
    ['atm10_ferias_extras.snbt', bonus],
  ];
  for (const [fn, content] of outputs) {
    fs.writeFileSync(path.join(CHAPTERS_OUT, fn), content, 'utf8');
  }
  const copiedImgs = copyReferencedQuestpics(outputs.map(([, c]) => c));
  return { files: outputs.map(([fn]) => fn), copiedImgs };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = buildAllQuests();
  console.log(`Built ${res.files.length} quest chapters (${res.files.join(', ')}) and copied ${res.copiedImgs} questpic textures.`);
}
