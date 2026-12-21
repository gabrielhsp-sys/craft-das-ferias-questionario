import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createRequire } from 'node:module';

import {
  buildDatapack,
  buildGiveBookCommand,
  createGuidePages,
  escapeSnbtSingleQuoted,
  estimatePageLines
} from '../build-datapack.mjs';

const require = createRequire(import.meta.url);
const AdmZip = require('../../launcher/node_modules/adm-zip');

describe('modpack/build-datapack.mjs', () => {
  it('generates valid JSON book pages within Minecraft 1.20.1 line and command limits', () => {
    const pages = createGuidePages();
    assert.ok(pages.length >= 10 && pages.length <= 100);

    for (let i = 0; i < pages.length; i += 1) {
      const page = pages[i];
      const serialized = JSON.stringify(page);
      const parsed = JSON.parse(serialized);
      assert.ok(Array.isArray(parsed) && parsed.length > 0, `page ${i + 1} empty`);

      const lines = estimatePageLines(page);
      assert.ok(lines <= 13, `page ${i + 1} exceeds 13 estimated lines (got ${lines})`);
    }

    const cmd = buildGiveBookCommand();
    assert.ok(cmd.startsWith('give @s minecraft:written_book{'));
    assert.ok(cmd.includes('title:"Guia do Servidor"'));
    assert.ok(cmd.length < 30000);
  });

  it('escapes SNBT single-quoted strings without corrupting JSON newline escapes', () => {
    const json = JSON.stringify([{ text: "Line1\nYUNG's" }]);
    const snbt = escapeSnbtSingleQuoted(json);
    assert.ok(snbt.startsWith("'") && snbt.endsWith("'"));
    assert.match(snbt, /\\\\n/);
    assert.match(snbt, /YUNG\\'s/);
  });

  it('builds a valid pack_format 15 datapack zip with first-join tag and /trigger guia', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-dp-'));
    try {
      const srcDir = path.join(tmp, 'src');
      const zipOutPath = path.join(tmp, 'craft_das_ferias_guia.zip');
      const res = buildDatapack({ srcDir, zipOutPath });
      assert.equal(res.fileCount, 10);
      assert.equal(res.pageCount, 16);
      assert.ok(fs.existsSync(zipOutPath));

      const zip = new AdmZip(zipOutPath);
      const entries = zip.getEntries().map((e) => e.entryName);
      assert.ok(entries.includes('pack.mcmeta'));
      assert.ok(entries.includes('data/minecraft/tags/functions/load.json'));
      assert.ok(entries.includes('data/minecraft/tags/functions/tick.json'));
      assert.ok(entries.includes('data/craft_guia/functions/entregar_livro.mcfunction'));
      assert.ok(entries.includes('data/craft_guia/functions/construir_praca.mcfunction'));
      assert.ok(entries.includes('data/craft_guia/functions/limpar_praca_antiga.mcfunction'));

      const cmd = buildGiveBookCommand();
      assert.ok(cmd.includes('/skin set mojang '));
      assert.ok(cmd.includes('/skin set web classic'));
      assert.ok(!cmd.includes('/skin set <'));

      const fn = zip.readAsText('data/craft_guia/functions/construir_praca.mcfunction');
      assert.ok(fn.includes('setworldspawn 0 65 2 180'));
      assert.ok(fn.includes('waystones:waystone[facing=south,half=lower]'));
      assert.ok(fn.includes('supplementaries:notice_board[facing=south,has_book=true]'));
      assert.ok(fn.includes('/skin set mojang <nick>'));
      assert.ok(fn.includes('/skin set web classic'));
      assert.ok(fn.includes('mighty_mail:post_box[facing=south]'));
      assert.ok(fn.includes('handcrafted:bench['));
      assert.ok(fn.includes('cave_vines[berries=true]'));

      const mcmeta = JSON.parse(zip.readAsText('pack.mcmeta'));
      assert.equal(mcmeta.pack.pack_format, 15);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
