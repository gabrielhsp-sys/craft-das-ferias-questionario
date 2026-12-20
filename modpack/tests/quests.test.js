import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MODPACK_DIR = path.resolve(__dirname, '..');
const QUESTS_OUT = path.join(MODPACK_DIR, 'overrides', 'config', 'ftbquests', 'quests');
const CHAPTERS_OUT = path.join(QUESTS_OUT, 'chapters');
const QUESTPICS_OUT = path.join(MODPACK_DIR, 'overrides', 'kubejs', 'assets', 'atm', 'textures', 'questpics');
const CACHE_EXTRAS = path.join(MODPACK_DIR, 'cache', 'extras');

const EXPECTED_CHAPTERS = [
  'aether.snbt',
  'ice__fire.snbt',
  'theurgy.snbt',
  'relics.snbt',
  'atm10_ferias_extras.snbt',
];

function checkSnbtBalance(text) {
  let curly = 0;
  let square = 0;
  let inStr = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== '\\') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === '{') curly++;
    else if (ch === '}') curly--;
    else if (ch === '[') square++;
    else if (ch === ']') square--;
    assert.ok(curly >= 0, `Negative {} balance at index ${i}`);
    assert.ok(square >= 0, `Negative [] balance at index ${i}`);
  }
  assert.equal(inStr, false, 'Unclosed string literal in SNBT');
  assert.equal(curly, 0, `Unbalanced {} in SNBT (delta=${curly})`);
  assert.equal(square, 0, `Unbalanced [] in SNBT (delta=${square})`);
}

function listZipEntriesFromExtras() {
  const items = new Set();
  const structs = new Set();
  const advs = new Set();
  const tags = new Set();
  if (!fs.existsSync(CACHE_EXTRAS)) return null;

  const pyOut = execFileSync(
    'python3',
    [
      '-c',
      `import glob, json, re, zipfile
items, structs, advs, tags = set(), set(), set(), set()
for jp in glob.glob(${JSON.stringify(CACHE_EXTRAS)} + '/*.jar'):
    with zipfile.ZipFile(jp) as zf:
        for n in zf.namelist():
            if (m := re.match(r'^assets/([^/]+)/models/item/(.+)\\.json$', n)):
                items.add(f"{m.group(1)}:{m.group(2)}")
            elif (m := re.match(r'^data/([^/]+)/worldgen/structure/(.+)\\.json$', n)):
                structs.add(f"{m.group(1)}:{m.group(2)}")
            elif (m := re.match(r'^data/([^/]+)/advancements/(.+)\\.json$', n)):
                advs.add(f"{m.group(1)}:{m.group(2)}")
            elif (m := re.match(r'^data/([^/]+)/tags/items/(.+)\\.json$', n)):
                tags.add(f"{m.group(1)}:{m.group(2)}")
print(json.dumps({"items": sorted(items), "structs": sorted(structs), "advs": sorted(advs), "tags": sorted(tags)}))`,
    ],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }
  );
  const parsed = JSON.parse(pyOut);
  return {
    items: new Set(parsed.items),
    structs: new Set(parsed.structs),
    advs: new Set(parsed.advs),
    tags: new Set(parsed.tags),
  };
}

describe('ATM10 + Ferias Extras FTB Quests port', () => {
  it('writes chapter_groups.snbt with all 8 ATM9 groups + ATM10 & Férias group', () => {
    const grpPath = path.join(QUESTS_OUT, 'chapter_groups.snbt');
    assert.ok(fs.existsSync(grpPath));
    const txt = fs.readFileSync(grpPath, 'utf8');
    checkSnbtBalance(txt);
    assert.match(txt, /id: "7F4E9D2C1B8A6035", title: "ATM10 & Férias"/);
    for (let i = 1; i <= 8; i++) {
      assert.match(txt, new RegExp(`atm9\\.chapters\\.group\\.${i}\\.`));
    }
  });

  it('writes all 5 balanced SNBT chapters without 1.21-only syntax or ID collisions', () => {
    const seenIds = new Map();
    const atm9Dir = '/mnt/c/Users/DarkOS/AppData/Roaming/PrismLauncher/instances/All the Mods 9 - No Frills/minecraft/config/ftbquests/quests';
    const atm9Ids = new Set();
    if (fs.existsSync(atm9Dir)) {
      const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) walk(p);
          else if (e.name.endsWith('.snbt')) {
            for (const m of fs.readFileSync(p, 'utf8').matchAll(/\bid:\s*"([0-9A-F]{16})"/g)) {
              atm9Ids.add(m[1]);
            }
          }
        }
      };
      walk(atm9Dir);
    }

    for (const file of EXPECTED_CHAPTERS) {
      const full = path.join(CHAPTERS_OUT, file);
      assert.ok(fs.existsSync(full), `Missing ${file}`);
      const txt = fs.readFileSync(full, 'utf8');
      checkSnbtBalance(txt);

      assert.doesNotMatch(txt, /\bcomponents:/, `${file} still has 1.21 components:`);
      assert.doesNotMatch(txt, /ftbfiltersystem:/, `${file} still has 1.21 ftbfiltersystem:`);
      assert.doesNotMatch(txt, /#c:/, `${file} still has #c: tag`);
      assert.doesNotMatch(txt, /click_action:/, `${file} still has 1.21 click_action:`);
      assert.doesNotMatch(txt, /entity_face/, `${file} still has 1.21 entity_face`);
      assert.doesNotMatch(txt, /dragonscale_amethyst|dragonegg_amethyst/, `${file} has wrong amethyst spelling`);
      assert.match(txt, /\bgroup: "7F4E9D2C1B8A6035"/, `${file} missing Férias group ID`);

      for (const m of txt.matchAll(/\bid:\s*"([0-9A-F]{16})"/g)) {
        const id = m[1];
        assert.ok(!atm9Ids.has(id), `${file} collides with ATM9 ID ${id}`);
        assert.ok(!seenIds.has(id), `${file} collides with ${seenIds.get(id)} on ID ${id}`);
        seenIds.set(id, file);
      }

      // Every referenced questpic PNG must exist in overrides/kubejs/assets/atm/textures/questpics/
      for (const m of txt.matchAll(/image:\s*"atm:textures\/questpics\/([^"]+)"/g)) {
        const imgPath = path.join(QUESTPICS_OUT, m[1]);
        assert.ok(fs.existsSync(imgPath), `Missing questpic ${m[1]} referenced in ${file}`);
      }
    }
  });

  it('verifies every non-vanilla item, structure, advancement, and item tag against local extra jars', () => {
    const idx = listZipEntriesFromExtras();
    if (!idx) return; // skip cleanly if extras cache is absent in CI

    for (const file of EXPECTED_CHAPTERS) {
      const txt = fs.readFileSync(path.join(CHAPTERS_OUT, file), 'utf8');
      for (const m of txt.matchAll(/\bstructure:\s*"([^"]+)"/g)) {
        assert.ok(idx.structs.has(m[1]), `${file}: unknown 1.20.1 structure ${m[1]}`);
      }
      for (const m of txt.matchAll(/\badvancement:\s*"([^"]+)"/g)) {
        assert.ok(idx.advs.has(m[1]), `${file}: unknown advancement ${m[1]}`);
      }
      for (const m of txt.matchAll(/\bvalue:\s*"([^"]+)"/g)) {
        assert.ok(idx.tags.has(m[1]), `${file}: unknown item tag ${m[1]}`);
      }
      // Check item refs added by extra mods
      const extraMods = new Set([
        'aether', 'iceandfire', 'theurgy', 'relics', 'malum', 'alexsmobs', 'mowziesmobs',
        'bosses_of_mass_destruction', 'sfm', 'mffs', 'securitycraft', 'rechiseled',
        'rechiseledcreate', 'tempad', 'easy_piglins', 'tesseract', 'chunkloaders',
        'mekanismcovers', 'cable_facades', 'camera', 'mighty_mail', 'dummmmmmy',
      ]);
      const refs = new Set();
      for (const m of txt.matchAll(/(?:item|icon):\s*"([a-z0-9_]+:[a-z0-9_/]+)"/g)) refs.add(m[1]);
      for (const m of txt.matchAll(/item:\s*\{[\s\S]{0,160}?\bid:\s*"([a-z0-9_]+:[a-z0-9_/]+)"/g)) refs.add(m[1]);
      for (const m of txt.matchAll(/\{ Count: 1b, id: "([a-z0-9_]+:[a-z0-9_/]+)" \}/g)) refs.add(m[1]);

      for (const ref of refs) {
        const ns = ref.split(':')[0];
        if (extraMods.has(ns)) {
          assert.ok(idx.items.has(ref), `${file}: missing 1.20.1 extra item ${ref}`);
        }
      }
    }
  });

  it('provides a complete PT-BR translation for Pool Table matching en_us keys and placeholders', () => {
    const ptPath = path.join(MODPACK_DIR, 'overrides', 'kubejs', 'assets', 'pooltable', 'lang', 'pt_br.json');
    assert.ok(fs.existsSync(ptPath), 'Missing pooltable pt_br.json');
    const pt = JSON.parse(fs.readFileSync(ptPath, 'utf8'));

    const jarPath = path.join(CACHE_EXTRAS, 'pooltable-forge-1.20.1-1.9.1.jar');
    if (!fs.existsSync(jarPath)) return;

    const enRaw = execFileSync(
      'python3',
      ['-c', `import zipfile; print(zipfile.ZipFile(${JSON.stringify(jarPath)}).read("assets/pooltable/lang/en_us.json").decode("utf-8"))`],
      { encoding: 'utf8' }
    );
    const en = JSON.parse(enRaw);
    assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
    for (const [k, v] of Object.entries(en)) {
      const enPh = (v.match(/%s/g) || []).length;
      const ptPh = (pt[k].match(/%s/g) || []).length;
      assert.equal(ptPh, enPh, `Placeholder mismatch in ${k}`);
    }
  });
});
