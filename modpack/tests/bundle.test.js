import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { buildBundle } from '../build-bundle.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');
const require = createRequire(import.meta.url);

const { validateManifest } = require('../../launcher/src/core/manifest.js');
const { applyBundle, readInstalledState } = require('../../launcher/src/core/sync.js');
const AdmZip = require('../../launcher/node_modules/adm-zip');

function makeTempDir(prefix = 'craft-bundle-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('modpack/build-bundle.mjs', () => {
  it('builds a valid .zip + manifest.json with overrides, excludes saves/, and integrates cleanly with sync.js', async () => {
    const tmp = makeTempDir();
    try {
      const sourceDir = path.join(tmp, 'atm9nf-source');
      const outDir = path.join(tmp, 'out');
      const instanceDir = path.join(tmp, 'player-instance');

      // Populate mock ATM9-NF source instance
      fs.mkdirSync(path.join(sourceDir, 'mods'), { recursive: true });
      fs.mkdirSync(path.join(sourceDir, 'config'), { recursive: true });
      fs.mkdirSync(path.join(sourceDir, 'kubejs'), { recursive: true });
      fs.mkdirSync(path.join(sourceDir, 'saves', 'DevWorld'), { recursive: true });

      fs.writeFileSync(path.join(sourceDir, 'mods', 'allthemodium.jar'), 'fake-jar-bytes');
      fs.writeFileSync(path.join(sourceDir, 'config', 'allthemods.toml'), 'difficulty = "normal"\n');
      fs.writeFileSync(path.join(sourceDir, 'config', 'oculus.properties'), 'enableShaders=true\n');
      fs.writeFileSync(path.join(sourceDir, 'kubejs', 'recipes.js'), '// recipes');
      fs.writeFileSync(path.join(sourceDir, 'saves', 'DevWorld', 'level.dat'), 'do-not-package');

      // Run bundler using real modpack/overrides
      const result = buildBundle({
        sourceDir,
        overridesDir: path.join(repoRoot, 'modpack', 'overrides'),
        outDir,
        packVersion: '0.2.0',
        mcVersion: '1.20.1',
        forgeVersion: '47.4.0',
        minLauncherVersion: '0.2.17',
        serverAddress: 'play.craft.test:25565',
        localUrl: true
      });

      assert.ok(fs.existsSync(result.bundlePath));
      assert.ok(fs.existsSync(result.manifestPath));

      // Verify manifest matches launcher schema and actual file hash/size
      const manifestRaw = JSON.parse(fs.readFileSync(result.manifestPath, 'utf8'));
      const manifest = validateManifest(manifestRaw);
      assert.equal(manifest.minLauncherVersion, '0.2.17');

      const actualSha = crypto
        .createHash('sha256')
        .update(fs.readFileSync(result.bundlePath))
        .digest('hex');
      const actualSize = fs.statSync(result.bundlePath).size;

      assert.equal(manifest.bundleSha256, actualSha);
      assert.equal(manifest.bundleSize, actualSize);
      assert.equal(manifest.serverAddress, 'play.craft.test:25565');
      assert.equal(manifest.azureClientId, '');
      assert.ok(manifest.bundleUrl.startsWith('file://'));

      // Verify zip contents: overrides applied, saves/ excluded
      const zip = new AdmZip(result.bundlePath);
      const entryNames = zip.getEntries().map((e) => e.entryName);
      assert.ok(entryNames.includes('mods/allthemodium.jar'));
      assert.ok(entryNames.includes('options.txt'));
      assert.ok(entryNames.includes('config/oculus.properties'));
      assert.equal(entryNames.some((n) => n.startsWith('saves/')), false);
      assert.match(zip.readAsText('config/oculus.properties'), /enableShaders=false/);

      // Pre-populate player saves/ and verify sync.js accepts the built bundle while preserving saves/
      fs.mkdirSync(path.join(instanceDir, 'saves', 'FeriasMundo'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'saves', 'FeriasMundo', 'level.dat'), 'keep-me');

      await applyBundle({
        zipPath: result.bundlePath,
        expectedSha256: manifest.bundleSha256,
        instanceDir,
        packVersion: manifest.packVersion,
        mcVersion: manifest.mcVersion,
        forgeVersion: manifest.forgeVersion,
        serverAddress: manifest.serverAddress
      });

      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'saves', 'FeriasMundo', 'level.dat'), 'utf8'),
        'keep-me'
      );
      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'mods', 'allthemodium.jar'), 'utf8'),
        'fake-jar-bytes'
      );
      assert.match(fs.readFileSync(path.join(instanceDir, 'options.txt'), 'utf8'), /renderDistance:8/);
      assert.equal(readInstalledState(instanceDir).bundleSha256, actualSha);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('exits with non-zero code and clear message when --source does not exist', () => {
    const scriptPath = path.join(repoRoot, 'modpack', 'build-bundle.mjs');
    let failed = false;
    try {
      execFileSync(process.execPath, [scriptPath, '--source', '/caminho/que/nao/existe/atm9nf'], {
        encoding: 'utf8',
        stdio: 'pipe'
      });
    } catch (err) {
      failed = true;
      assert.notEqual(err.status, 0);
      assert.match(err.stderr, /não encontrada|inválida/i);
    }
    assert.equal(failed, true);
  });
});
