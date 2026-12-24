import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import { buildBundle } from '../build-bundle.mjs';
import { readExtras, serverMods, resolveCachedJars, selectModrinthVersion, EXTRAS_FILE } from '../extras.mjs';

const require = createRequire(import.meta.url);
const AdmZip = require('../../launcher/node_modules/adm-zip');

function setup({ corrupt = false, duplicate = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-extras-test-'));
  const source = path.join(tmp, 'src');
  const cache = path.join(tmp, 'cache');
  fs.mkdirSync(path.join(source, 'mods'), { recursive: true });
  fs.mkdirSync(cache);
  fs.writeFileSync(path.join(source, 'mods', 'base.jar'), 'base');
  if (duplicate) fs.writeFileSync(path.join(source, 'mods', 'voice.jar'), 'dup');

  const mods = [
    { slug: 'fps', side: 'client', filename: 'fps.jar', body: 'fps-bytes' },
    { slug: 'voice', side: 'both', filename: 'voice.jar', body: 'voice-bytes' }
  ].map((m) => {
    fs.writeFileSync(path.join(cache, m.filename), corrupt && m.slug === 'voice' ? 'tampered' : m.body);
    const sha512 = crypto.createHash('sha512').update(m.body).digest('hex');
    return { slug: m.slug, side: m.side, filename: m.filename, sha512 };
  });
  const extrasFile = path.join(tmp, 'extras.json');
  fs.writeFileSync(extrasFile, JSON.stringify({ minecraft: '1.20.1', loader: 'forge', mods }));
  return { tmp, source, cache, extrasFile };
}

describe('modpack/extras.mjs', () => {
  it('a lista do repositório está travada (versão, url e sha512 em todo mod)', () => {
    const data = readExtras(EXTRAS_FILE);
    assert.ok(data.mods.length > 0);
    for (const m of data.mods) {
      assert.match(m.sha512 || '', /^[0-9a-f]{128}$/, `${m.slug} sem sha512`);
      assert.ok(
        m.url && (
          m.url.startsWith('https://cdn.modrinth.com/') ||
          m.url.startsWith('https://github.com/') ||
          m.url.startsWith('https://mediafilez.forgecdn.net/')
        ),
        `${m.slug} sem url válida (Modrinth, GitHub ou ForgeCDN)`
      );
    }
  });

  it('servidor recebe só os mods que não são só-cliente', () => {
    const { tmp, extrasFile } = setup();
    try {
      assert.deepEqual(serverMods(readExtras(extrasFile)).map((m) => m.slug), ['voice']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('buildBundle --extras põe os jars em mods/ do bundle', () => {
    const { tmp, source, cache, extrasFile } = setup();
    try {
      const out = path.join(tmp, 'out');
      const res = buildBundle({ sourceDir: source, outDir: out, overridesDir: null, extras: true, extrasFile, extrasCacheDir: cache });
      assert.equal(res.extrasCount, 2);
      const names = new AdmZip(res.bundlePath).getEntries().map((e) => e.entryName).sort();
      assert.deepEqual(names, ['mods/base.jar', 'mods/fps.jar', 'mods/voice.jar']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('jar adulterado no cache derruba o build', () => {
    const { tmp, source, cache, extrasFile } = setup({ corrupt: true });
    try {
      assert.throws(() => resolveCachedJars(readExtras(extrasFile), cache), /sha512 não confere/);
      assert.throws(
        () => buildBundle({ sourceDir: source, outDir: path.join(tmp, 'out'), overridesDir: null, extras: true, extrasFile, extrasCacheDir: cache }),
        /sha512 não confere/
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('extra que já existe na origem com o mesmo conteúdo entra uma vez só', () => {
    const { tmp, source, cache, extrasFile } = setup();
    try {
      fs.writeFileSync(path.join(source, 'mods', 'voice.jar'), 'voice-bytes');
      const res = buildBundle({ sourceDir: source, outDir: path.join(tmp, 'out'), overridesDir: null, extras: true, extrasFile, extrasCacheDir: cache });
      const names = new AdmZip(res.bundlePath).getEntries().map((e) => e.entryName).sort();
      assert.deepEqual(names, ['mods/base.jar', 'mods/fps.jar', 'mods/voice.jar']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('extra que já existe na origem com outro conteúdo é recusado', () => {
    const { tmp, source, cache, extrasFile } = setup({ duplicate: true });
    try {
      assert.throws(
        () => buildBundle({ sourceDir: source, outDir: path.join(tmp, 'out'), overridesDir: null, extras: true, extrasFile, extrasCacheDir: cache }),
        /outro conteúdo/
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('replacesPrefix remove jar incompatível da origem antes de aplicar o fixado', () => {
    const { tmp, source, cache, extrasFile } = setup();
    try {
      fs.writeFileSync(path.join(source, 'mods', 'oculus-mc1.20.1-1.8.0.jar'), 'old-oculus');
      fs.writeFileSync(path.join(cache, 'oculus-mc1.20.1-1.7.0.jar'), 'oculus-170');
      const data = readExtras(extrasFile);
      data.mods.push({
        slug: 'oculus',
        side: 'client',
        replacesPrefix: 'oculus-mc1.20.1-',
        filename: 'oculus-mc1.20.1-1.7.0.jar',
        sha512: crypto.createHash('sha512').update('oculus-170').digest('hex')
      });
      fs.writeFileSync(extrasFile, JSON.stringify(data));
      const res = buildBundle({ sourceDir: source, outDir: path.join(tmp, 'out'), overridesDir: null, extras: true, extrasFile, extrasCacheDir: cache });
      const names = new AdmZip(res.bundlePath).getEntries().map((e) => e.entryName).sort();
      assert.deepEqual(names, ['mods/base.jar', 'mods/fps.jar', 'mods/oculus-mc1.20.1-1.7.0.jar', 'mods/voice.jar']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('removePrefixes remove mods client-side indesejados sem exigir substituto', () => {
    const { tmp, source, cache, extrasFile } = setup();
    try {
      fs.writeFileSync(path.join(source, 'mods', 'DarkModeEverywhere-1.20.1-1.2.3.jar'), 'darkmode');
      const data = readExtras(extrasFile);
      data.removePrefixes = ['DarkModeEverywhere-'];
      fs.writeFileSync(extrasFile, JSON.stringify(data));
      const res = buildBundle({ sourceDir: source, outDir: path.join(tmp, 'out'), overridesDir: null, extras: true, extrasFile, extrasCacheDir: cache });
      const names = new AdmZip(res.bundlePath).getEntries().map((e) => e.entryName).sort();
      assert.deepEqual(names, ['mods/base.jar', 'mods/fps.jar', 'mods/voice.jar']);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('lock() falha explícitamente se pinVersion estiver ausente no Modrinth em vez de cair para outra versão', () => {
    const versions = [{ id: 'v1', version_number: '2.0.0', version_type: 'release' }];
    assert.throws(
      () => selectModrinthVersion(versions, { slug: 'oculus', pinVersion: 'mc1.20.1-1.7.0' }, 'forge', '1.20.1'),
      /pinVersion "mc1\.20\.1-1\.7\.0" não encontrada/i
    );
    const chosen = selectModrinthVersion(versions, { slug: 'oculus', pinVersion: '2.0.0' }, 'forge', '1.20.1');
    assert.equal(chosen.id, 'v1');
  });
});
