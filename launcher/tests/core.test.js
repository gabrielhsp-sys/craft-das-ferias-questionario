'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const AdmZip = require('../node_modules/adm-zip');

const { GB, calculateRam, getJvmArgs, getJvmEnv } = require('../src/core/ram');
const {
  validateNick,
  offlineUuid,
  createOfflineAuth,
  checkMicrosoftAvailability
} = require('../src/core/auth');
const {
  validateManifest,
  parseManifestJson,
  isVersionBelow,
  hashFileSha256,
  verifySha256,
  needsSync,
  resolveLaunchSource,
  buildExitReport
} = require('../src/core/manifest');
const {
  readInstalledState,
  isInstanceInstalled,
  applyBundle,
  cleanupDownloadCaches
} = require('../src/core/sync');
const {
  encodeServersDat,
  decodeServersDat,
  ensureServerEntry
} = require('../src/core/servers');
const { parseServerAddress, queryServerStatus, writeVarInt } = require('../src/core/server-status');
const {
  fetchText,
  downloadFile,
  getPaths,
  getManifestUrl,
  readUserConfig,
  writeUserConfig,
  rotateLogFile
} = require('../src/config');
const { getAdoptiumDownloadInfo, findJavaExecutable } = require('../src/java');
const {
  buildForgeInstallerInfo,
  extractForgeJvmArgs,
  invalidateStaleForgeCache
} = require('../src/minecraft');

function makeTempDir(prefix = 'craft-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createZip(destPath, files) {
  const zip = new AdmZip();
  for (const [name, content] of Object.entries(files)) {
    zip.addFile(name, Buffer.from(content, 'utf8'));
  }
  zip.writeZip(destPath);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(destPath)).digest('hex');
  return hash;
}

describe('RAM calculation (AD-4)', () => {
  it('returns expected defaults for 8 GB, 10.9 GB iGPU, 12 GB, 16 GB, and 32 GB machines', () => {
    assert.equal(calculateRam(8 * GB).xmx, '4096M');
    assert.equal(calculateRam(10.9 * GB).xmx, '5120M');
    assert.equal(calculateRam(10.9 * GB).safeMaxMb, 5632);
    assert.equal(calculateRam(12 * GB).xmx, '5632M');
    assert.equal(calculateRam(12 * GB).safeMaxMb, 6144);
    assert.equal(calculateRam(16 * GB).xmx, '7168M');
    assert.equal(calculateRam(32 * GB).xmx, '8192M');
  });

  it('allows manual RAM above detected/safe ceiling up to 16 GB+ while flagging aboveSafeLimit', () => {
    const on12GbHigh = calculateRam(12 * GB, 10240);
    assert.equal(on12GbHigh.xmx, '10240M');
    assert.equal(on12GbHigh.clamped, false);
    assert.equal(on12GbHigh.aboveSafeLimit, true);

    const onWslManual7Gb = calculateRam(7.7 * GB, 7168);
    assert.equal(onWslManual7Gb.minMb, 2048);
    assert.equal(onWslManual7Gb.maxMb, 16384);
    assert.equal(onWslManual7Gb.xmx, '7168M');
    assert.equal(onWslManual7Gb.aboveSafeLimit, true);

    const on16GbValid = calculateRam(16 * GB, 8192);
    assert.equal(on16GbValid.xmx, '8192M');
    assert.equal(on16GbValid.clamped, false);
    assert.equal(on16GbValid.aboveSafeLimit, false);
    assert.equal(on16GbValid.safeMaxMb, 9216);

    const on16GbOver = calculateRam(16 * GB, 10240);
    assert.equal(on16GbOver.xmx, '10240M');
    assert.equal(on16GbOver.aboveSafeLimit, true);

    const tooLow = calculateRam(16 * GB, 1024);
    assert.equal(tooLow.xmx, '2048M');
    assert.equal(tooLow.clamped, true);

    const overAbsoluteMax = calculateRam(16 * GB, 99999);
    assert.equal(overAbsoluteMax.xmx, '16384M');
    assert.equal(overAbsoluteMax.clamped, true);
  });

  it('provides G1GC JVM args, Linux MALLOC_ARENA_MAX=2 env, and Windows LWJGL system allocator override', () => {
    const winArgs = getJvmArgs('win32');
    assert.ok(winArgs.includes('-XX:+UseG1GC'));
    assert.ok(winArgs.includes('-XX:+UseStringDeduplication'));
    assert.ok(winArgs.includes('-XX:SoftRefLRUPolicyMSPerMB=50'));
    assert.ok(winArgs.includes('-Dorg.lwjgl.system.allocator=system'));

    const linuxArgs = getJvmArgs('linux');
    assert.ok(linuxArgs.includes('-XX:+UseG1GC'));
    assert.equal(linuxArgs.includes('-Dorg.lwjgl.system.allocator=system'), false);

    assert.equal(getJvmEnv('linux', {}).MALLOC_ARENA_MAX, '2');
    assert.equal(getJvmEnv('linux', { MALLOC_ARENA_MAX: '4' }).MALLOC_ARENA_MAX, '4');
    assert.equal(getJvmEnv('win32', {}).MALLOC_ARENA_MAX, undefined);
  });

  it('rotates launcher.log to launcher.prev.log when exceeding maxBytes', () => {
    const tmp = makeTempDir();
    try {
      const logFile = path.join(tmp, 'launcher.log');
      const prevFile = path.join(tmp, 'launcher.prev.log');
      fs.writeFileSync(logFile, 'small log\n', 'utf8');
      assert.equal(rotateLogFile(logFile, 1024).rotated, false);

      fs.writeFileSync(logFile, 'x'.repeat(2048), 'utf8');
      const res = rotateLogFile(logFile, 1024);
      assert.equal(res.rotated, true);
      assert.equal(fs.existsSync(logFile), false);
      assert.equal(fs.existsSync(prevFile), true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Auth: offline nick & pluggable Microsoft (AD-2)', () => {
  it('generates deterministic RFC 4122 v3 UUID and MCLC payload for valid nick', () => {
    const check = validateNick('zTheXSz');
    assert.equal(check.valid, true);

    const uuid1 = offlineUuid('zTheXSz');
    const uuid2 = offlineUuid('zTheXSz');
    assert.equal(uuid1, uuid2);
    // Check version 3 nibble and RFC 4122 variant nibble
    assert.match(uuid1, /^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    const auth = createOfflineAuth('zTheXSz');
    assert.equal(auth.name, 'zTheXSz');
    assert.equal(auth.uuid, uuid1);
    assert.ok(auth.access_token.length === 32);
    assert.equal(auth.meta.type, 'offline');
  });

  it('rejects short, long, or invalid-character nicks with a clear message', () => {
    for (const bad of ['ab', 'a b!', '', 'nick_muito_grande_demais', 'joão', 'foo-bar']) {
      const res = validateNick(bad);
      assert.equal(res.valid, false, `Expected "${bad}" to be invalid`);
      assert.ok(res.error && res.error.length > 5);
      assert.throws(() => createOfflineAuth(bad));
    }
  });

  it('enables Microsoft login via msmc default flow and uses custom azureClientId when provided', () => {
    const empty = checkMicrosoftAvailability({ azureClientId: '' });
    assert.equal(empty.available, true);
    assert.equal(empty.mode, 'default');
    assert.equal(empty.clientId, '');

    const missing = checkMicrosoftAvailability(null);
    assert.equal(missing.available, true);
    assert.equal(missing.mode, 'default');

    const enabled = checkMicrosoftAvailability({ azureClientId: '12345678-abcd-efgh' });
    assert.equal(enabled.available, true);
    assert.equal(enabled.mode, 'custom');
    assert.equal(enabled.clientId, '12345678-abcd-efgh');
  });
});

describe('Manifest validation & SHA-256 verification (AD-3)', () => {
  const validManifest = {
    packVersion: '0.2.0',
    mcVersion: '1.20.1',
    forgeVersion: '47.4.0',
    serverAddress: 'play.craft.local:25565',
    azureClientId: '',
    bundleUrl: 'https://example.com/atm9nf-bundle-0.2.0.zip',
    bundleSha256: 'a'.repeat(64),
    bundleSize: 123456
  };

  it('parses and normalizes valid manifest JSON', () => {
    const parsed = parseManifestJson(JSON.stringify({ ...validManifest, bundleSha256: 'A'.repeat(64) }));
    assert.equal(parsed.packVersion, '0.2.0');
    assert.equal(parsed.bundleSha256, 'a'.repeat(64));
  });

  it('rejects corrupted JSON and missing/invalid fields', () => {
    assert.throws(() => parseManifestJson('{not json'), /JSON inválido/i);
    assert.throws(() => validateManifest({ ...validManifest, bundleSha256: 'short' }), /SHA-256/i);
    assert.throws(() => validateManifest({ ...validManifest, bundleUrl: 'ftp://bad' }), /bundleUrl/i);
    assert.throws(() => validateManifest({ ...validManifest, packVersion: '' }), /packVersion/i);
  });

  it('detects when sync is needed', () => {
    const m = validateManifest({ ...validManifest, minLauncherVersion: '0.2.17' });
    assert.equal(m.minLauncherVersion, '0.2.17');
    assert.equal(isVersionBelow('0.2.16', '0.2.17'), true);
    assert.equal(isVersionBelow('0.2.17', '0.2.17'), false);
    assert.equal(isVersionBelow('0.2.18', '0.2.17'), false);
    assert.equal(needsSync(m, null), true);
    assert.equal(needsSync(m, { packVersion: '0.2.0', bundleSha256: 'a'.repeat(64) }), false);
    assert.equal(needsSync(m, { packVersion: '0.2.1', bundleSha256: 'a'.repeat(64) }), true);
    assert.equal(needsSync(m, { packVersion: '0.2.0', bundleSha256: 'b'.repeat(64) }), true);
  });

  it('computes and verifies SHA-256 of files on disk', async () => {
    const tmp = makeTempDir();
    try {
      const f = path.join(tmp, 'sample.bin');
      fs.writeFileSync(f, 'craft-das-ferias');
      const expected = await hashFileSha256(f);
      const okRes = await verifySha256(f, expected);
      assert.equal(okRes.ok, true);

      const badRes = await verifySha256(f, '0'.repeat(64));
      assert.equal(badRes.ok, false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('allows offline play with warning when manifest is unavailable but instance is installed, and blocks first-time install', () => {
    const offlineOk = resolveLaunchSource({
      manifest: null,
      installed: true,
      manifestError: 'ENOTFOUND'
    });
    assert.equal(offlineOk.ok, true);
    assert.equal(offlineOk.mode, 'offline-local');
    assert.match(offlineOk.warning, /instância local/i);

    const blocked = resolveLaunchSource({
      manifest: null,
      installed: false,
      manifestError: 'HTTP 500'
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.mode, 'blocked');
    assert.match(blocked.error, /HTTP 500/);
    assert.match(blocked.error, /Tentar de novo/i);
  });

  it('reports non-zero Minecraft exit codes with tail logs and logFile path', () => {
    const logs = Array.from({ length: 50 }, (_, i) => `line-${i + 1}`);
    const crash = buildExitReport(1, logs, '/tmp/logs/launcher.log');
    assert.equal(crash.crashed, true);
    assert.equal(crash.code, 1);
    assert.equal(crash.tailLogs.length, 40);
    assert.equal(crash.tailLogs[0], 'line-11');
    assert.equal(crash.logPath, '/tmp/logs/launcher.log');

    const clean = buildExitReport(0, logs, '/tmp/logs/launcher.log');
    assert.equal(clean.crashed, false);
    assert.equal(clean.code, 0);

    const benignWinTeardown = buildExitReport(
      3221226356,
      ['[minecraft/Minecraft]: Stopping!', 'Shutting down culling task!'],
      '/tmp/logs/launcher.log'
    );
    assert.equal(benignWinTeardown.crashed, false);
    assert.equal(benignWinTeardown.code, 0);
    assert.equal(benignWinTeardown.shutdownCode, 3221226356);
    assert.equal(benignWinTeardown.shutdownWarning, true);

    const oomKill = buildExitReport(137, logs, '/tmp/logs/launcher.log', 'SIGKILL');
    assert.equal(oomKill.crashed, true);
    assert.equal(oomKill.oomKilled, true);
    assert.equal(oomKill.signal, 'SIGKILL');

    const midGameHeapFault = buildExitReport(
      3221226356,
      [
        '[Render thread/INFO] [Oculus/]: Using shaderpack',
        '[Render thread/INFO] [ChunkBuilder/]: Stopping worker threads'
      ],
      '/tmp/logs/launcher.log'
    );
    assert.equal(midGameHeapFault.crashed, true);
    assert.equal(midGameHeapFault.code, 3221226356);
  });
});

describe('Modpack sync & player data preservation (AD-3)', () => {
  it('installs bundle, updates managed dirs cleanly, and preserves saves/screenshots/journeymap/xaero/options.txt', async () => {
    const tmp = makeTempDir();
    try {
      const instanceDir = path.join(tmp, 'instance');
      const zip1Path = path.join(tmp, 'v1.zip');
      const sha1 = createZip(zip1Path, {
        'mods/old-mod.jar': 'old-mod-binary',
        'config/atm.toml': 'version = 1',
        'kubejs/startup.js': '// v1',
        'defaultconfigs/base.toml': 'a = 1',
        'options.txt': 'renderDistance:8\nlang:pt_br\n'
      });

      // First install
      await applyBundle({
        zipPath: zip1Path,
        expectedSha256: sha1,
        instanceDir,
        packVersion: '0.2.0'
      });

      assert.equal(isInstanceInstalled(instanceDir), true);
      assert.equal(fs.readFileSync(path.join(instanceDir, 'mods', 'old-mod.jar'), 'utf8'), 'old-mod-binary');
      assert.match(fs.readFileSync(path.join(instanceDir, 'options.txt'), 'utf8'), /renderDistance:8/);

      // Simulate player data & customized options.txt
      fs.mkdirSync(path.join(instanceDir, 'saves', 'MeuMundo'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'saves', 'MeuMundo', 'level.dat'), 'precious-world');
      fs.mkdirSync(path.join(instanceDir, 'screenshots'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'screenshots', 'boss.png'), 'png-data');
      fs.mkdirSync(path.join(instanceDir, 'journeymap', 'data'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'journeymap', 'data', 'waypoints.json'), '{"home":[0,64,0]}');
      fs.mkdirSync(path.join(instanceDir, 'xaero'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'xaero', 'minimap.txt'), 'scale=2');
      fs.writeFileSync(path.join(instanceDir, 'options.txt'), 'renderDistance:12\nkey_jump:key.keyboard.space\n');

      // Update bundle v2 (even tries to include saves/ and options.txt!)
      const zip2Path = path.join(tmp, 'v2.zip');
      const sha2 = createZip(zip2Path, {
        'mods/new-mod.jar': 'new-mod-binary',
        'config/atm.toml': 'version = 2',
        'kubejs/startup.js': '// v2',
        'defaultconfigs/base.toml': 'a = 2',
        'options.txt': 'renderDistance:6\n',
        'saves/MeuMundo/level.dat': 'SHOULD-NEVER-OVERWRITE'
      });

      const res = await applyBundle({
        zipPath: zip2Path,
        expectedSha256: sha2,
        instanceDir,
        packVersion: '0.2.1'
      });

      // Managed dirs replaced (stale old-mod.jar removed)
      assert.equal(fs.existsSync(path.join(instanceDir, 'mods', 'old-mod.jar')), false);
      assert.equal(fs.readFileSync(path.join(instanceDir, 'mods', 'new-mod.jar'), 'utf8'), 'new-mod-binary');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'config', 'atm.toml'), 'utf8'), 'version = 2');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'kubejs', 'startup.js'), 'utf8'), '// v2');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'defaultconfigs', 'base.toml'), 'utf8'), 'a = 2');

      // Player data strictly preserved
      assert.equal(fs.readFileSync(path.join(instanceDir, 'saves', 'MeuMundo', 'level.dat'), 'utf8'), 'precious-world');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'screenshots', 'boss.png'), 'utf8'), 'png-data');
      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'journeymap', 'data', 'waypoints.json'), 'utf8'),
        '{"home":[0,64,0]}'
      );
      assert.equal(fs.readFileSync(path.join(instanceDir, 'xaero', 'minimap.txt'), 'utf8'), 'scale=2');
      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'options.txt'), 'utf8'),
        'renderDistance:12\nkey_jump:key.keyboard.space\n'
      );
      assert.ok(res.skippedExisting.includes('options.txt'));

      const state = readInstalledState(instanceDir);
      assert.equal(state.packVersion, '0.2.1');
      assert.equal(state.bundleSha256, sha2);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('aborts extraction on SHA-256 mismatch and leaves prior installation intact', async () => {
    const tmp = makeTempDir();
    try {
      const instanceDir = path.join(tmp, 'instance');
      fs.mkdirSync(path.join(instanceDir, 'mods'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'mods', 'existing.jar'), 'intact');

      const badZip = path.join(tmp, 'tampered.zip');
      createZip(badZip, { 'mods/evil.jar': 'bad' });

      await assert.rejects(
        () =>
          applyBundle({
            zipPath: badZip,
            expectedSha256: 'f'.repeat(64),
            instanceDir,
            packVersion: '0.9.9'
          }),
        /SHA-256 divergente/i
      );

      assert.equal(fs.readFileSync(path.join(instanceDir, 'mods', 'existing.jar'), 'utf8'), 'intact');
      assert.equal(fs.existsSync(path.join(instanceDir, 'mods', 'evil.jar')), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('blocks Zip Slip path traversal entries', async () => {
    const tmp = makeTempDir();
    try {
      const instanceDir = path.join(tmp, 'instance');
      const slipZip = path.join(tmp, 'slip.zip');
      // Build a real malicious Zip Slip archive by patching an equal-length entry name in the zip bytes
      const zip = new AdmZip();
      zip.addFile('aa/escaped.txt', Buffer.from('pwn', 'utf8'));
      const rawBuf = Buffer.from(zip.toBuffer());
      const needle = Buffer.from('aa/escaped.txt', 'utf8');
      const payload = Buffer.from('../escaped.txt', 'utf8');
      let idx = rawBuf.indexOf(needle);
      while (idx !== -1) {
        payload.copy(rawBuf, idx);
        idx = rawBuf.indexOf(needle, idx + payload.length);
      }
      fs.writeFileSync(slipZip, rawBuf);
      const sha = crypto.createHash('sha256').update(rawBuf).digest('hex');

      await assert.rejects(
        () =>
          applyBundle({
            zipPath: slipZip,
            expectedSha256: sha,
            instanceDir,
            packVersion: '0.2.0'
          }),
        /path traversal/i
      );
      assert.equal(fs.existsSync(path.join(tmp, 'escaped.txt')), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects absolute leading-slash entries and protects Saves/ and Options.txt case-insensitively', async () => {
    const tmp = makeTempDir();
    try {
      const instanceDir = path.join(tmp, 'instance');

      // 1. Absolute leading slash must be rejected before stripping
      const absZip = path.join(tmp, 'abs.zip');
      const zAbs = new AdmZip();
      zAbs.addFile('a/etc/passwd', Buffer.from('x', 'utf8'));
      const absBuf = Buffer.from(zAbs.toBuffer());
      const needle = Buffer.from('a/etc/passwd', 'utf8');
      const payload = Buffer.from('//etc/passwd', 'utf8');
      let idx = absBuf.indexOf(needle);
      while (idx !== -1) {
        payload.copy(absBuf, idx);
        idx = absBuf.indexOf(needle, idx + payload.length);
      }
      fs.writeFileSync(absZip, absBuf);
      const absSha = crypto.createHash('sha256').update(absBuf).digest('hex');

      await assert.rejects(
        () =>
          applyBundle({
            zipPath: absZip,
            expectedSha256: absSha,
            instanceDir,
            packVersion: '0.2.0'
          }),
        /Caminho absoluto/i
      );

      // 2. Case-insensitive protection for Saves/ and Options.txt
      fs.mkdirSync(path.join(instanceDir, 'saves', 'World1'), { recursive: true });
      fs.writeFileSync(path.join(instanceDir, 'saves', 'World1', 'level.dat'), 'keep');
      fs.writeFileSync(path.join(instanceDir, 'options.txt'), 'renderDistance:10\n');

      const caseZip = path.join(tmp, 'case.zip');
      const caseSha = createZip(caseZip, {
        'mods/a.jar': 'ok',
        'Saves/World1/level.dat': 'clobber',
        'Options.txt': 'renderDistance:2\n'
      });

      const res = await applyBundle({
        zipPath: caseZip,
        expectedSha256: caseSha,
        instanceDir,
        packVersion: '0.2.2'
      });

      assert.equal(fs.existsSync(path.join(instanceDir, 'Saves')), false);
      assert.equal(fs.readFileSync(path.join(instanceDir, 'saves', 'World1', 'level.dat'), 'utf8'), 'keep');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'options.txt'), 'utf8'), 'renderDistance:10\n');
      assert.equal(fs.existsSync(path.join(instanceDir, 'Options.txt')), false);
      assert.ok(res.skippedExisting.includes('Options.txt'));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('cleanupDownloadCaches removes bundle/temurin archives without touching Forge or Chromium cache', () => {
    const tmp = makeTempDir();
    try {
      const cacheDir = path.join(tmp, 'Cache');
      fs.mkdirSync(path.join(cacheDir, 'Cache_Data'), { recursive: true });
      fs.writeFileSync(path.join(cacheDir, 'bundle-0.2.13.zip'), 'old');
      fs.writeFileSync(path.join(cacheDir, 'bundle-0.2.14.zip.tmp'), 'partial');
      fs.writeFileSync(path.join(cacheDir, 'bundle-0.2.14.zip.part-1797717265'), 'orphaned-part');
      fs.writeFileSync(path.join(cacheDir, 'temurin-jre17-windows-x64.zip'), 'jre');
      fs.writeFileSync(path.join(cacheDir, 'temurin-jre17-windows-x64.zip.part-123'), 'jre-part');
      fs.writeFileSync(path.join(cacheDir, 'temurin-jre17-linux-x64.tar.gz'), 'jre-linux');
      fs.writeFileSync(path.join(cacheDir, 'forge-1.20.1-47.4.0-installer.jar'), 'keep-forge');
      fs.writeFileSync(path.join(cacheDir, 'Cache_Data', 'data_0'), 'keep-chromium');

      const removed = cleanupDownloadCaches(cacheDir).sort();
      assert.deepEqual(removed, [
        'bundle-0.2.13.zip',
        'bundle-0.2.14.zip.part-1797717265',
        'bundle-0.2.14.zip.tmp',
        'temurin-jre17-linux-x64.tar.gz',
        'temurin-jre17-windows-x64.zip',
        'temurin-jre17-windows-x64.zip.part-123'
      ]);
      assert.equal(fs.existsSync(path.join(cacheDir, 'forge-1.20.1-47.4.0-installer.jar')), true);
      assert.equal(fs.existsSync(path.join(cacheDir, 'Cache_Data', 'data_0')), true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('servers.dat NBT & OS helpers', () => {
  it('encodes, updates, and preserves other entries in servers.dat', () => {
    const tmp = makeTempDir();
    try {
      const initial = encodeServersDat([{ name: 'Outro Servidor', ip: 'outro.example:25565', acceptTextures: 1 }]);
      fs.writeFileSync(path.join(tmp, 'servers.dat'), initial);

      ensureServerEntry(tmp, 'ferias.example:25565', 'Craft das Férias');
      let list = decodeServersDat(fs.readFileSync(path.join(tmp, 'servers.dat')));
      assert.equal(list.length, 2);
      assert.equal(list[0].name, 'Craft das Férias');
      assert.equal(list[0].ip, 'ferias.example:25565');
      assert.equal(list[1].name, 'Outro Servidor');

      // Updating IP replaces existing entry without duplicating
      ensureServerEntry(tmp, 'novo-ip.example:25565', 'Craft das Férias');
      list = decodeServersDat(fs.readFileSync(path.join(tmp, 'servers.dat')));
      assert.equal(list.length, 2);
      assert.equal(list[0].ip, 'novo-ip.example:25565');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('resolves Adoptium Java 17 & Forge Maven URLs for Windows and Linux', () => {
    const win = getAdoptiumDownloadInfo('win32', 'x64');
    assert.match(win.url, /\/17\/ga\/windows\/x64\/jre\//);
    assert.equal(win.ext, '.zip');

    const lin = getAdoptiumDownloadInfo('linux', 'x64');
    assert.match(lin.url, /\/17\/ga\/linux\/x64\/jre\//);
    assert.equal(lin.ext, '.tar.gz');

    const forge = buildForgeInstallerInfo('1.20.1', '47.4.0');
    assert.equal(
      forge.url,
      'https://maven.minecraftforge.net/net/minecraftforge/forge/1.20.1-47.4.0/forge-1.20.1-47.4.0-installer.jar'
    );
  });

  it('extracts and resolves Forge 1.20.1 JPMS arguments.jvm and invalidates stale forge cache', () => {
    const tmp = makeTempDir();
    try {
      const instanceDir = path.join(tmp, 'instance');
      const installerJar = path.join(tmp, 'forge-1.20.1-47.4.0-installer.jar');
      const versionJson = {
        id: '1.20.1-forge-47.4.0',
        arguments: {
          jvm: [
            '-DlibraryDirectory=${library_directory}',
            '-p',
            '${library_directory}/cpw/mods/bootstraplauncher.jar${classpath_separator}${library_directory}/cpw/mods/securejarhandler.jar',
            '-Dforge.version=${version_name}',
            '--add-modules',
            'ALL-MODULE-PATH'
          ]
        }
      };
      createZip(installerJar, { 'version.json': JSON.stringify(versionJson) });

      const linuxArgs = extractForgeJvmArgs(installerJar, instanceDir, 'linux');
      const libDir = path.resolve(instanceDir, 'libraries');
      assert.ok(linuxArgs.includes(`-DlibraryDirectory=${libDir}`));
      assert.ok(
        linuxArgs.includes(
          `${libDir}/cpw/mods/bootstraplauncher.jar:${libDir}/cpw/mods/securejarhandler.jar`
        )
      );
      assert.ok(linuxArgs.includes('-Dforge.version=1.20.1-forge-47.4.0'));
      assert.ok(linuxArgs.includes('--add-modules'));

      const winArgs = extractForgeJvmArgs(installerJar, instanceDir, 'win32');
      assert.ok(
        winArgs.includes(
          `${libDir}/cpw/mods/bootstraplauncher.jar;${libDir}/cpw/mods/securejarhandler.jar`
        )
      );

      // Stale Forge cache invalidation
      const forgeCacheFile = path.join(instanceDir, 'forge', '1.20.1', 'version.json');
      fs.mkdirSync(path.dirname(forgeCacheFile), { recursive: true });
      fs.writeFileSync(forgeCacheFile, JSON.stringify({ id: '1.20.1-forge-47.3.0' }), 'utf8');

      const staleRes = invalidateStaleForgeCache(instanceDir, '1.20.1', '47.4.0');
      assert.equal(staleRes.invalidated, true);
      assert.equal(fs.existsSync(forgeCacheFile), false);

      // Matching Forge cache is preserved
      fs.writeFileSync(forgeCacheFile, JSON.stringify({ id: '1.20.1-forge-47.4.0' }), 'utf8');
      const freshRes = invalidateStaleForgeCache(instanceDir, '1.20.1', '47.4.0');
      assert.equal(freshRes.invalidated, false);
      assert.equal(fs.existsSync(forgeCacheFile), true);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('supports file:// URLs for local manifest and bundle testing', async () => {
    const tmp = makeTempDir();
    try {
      const src = path.join(tmp, 'manifest.json');
      const dst = path.join(tmp, 'downloaded.json');
      fs.writeFileSync(src, '{"ok":true}', 'utf8');

      const text = await fetchText(pathToFileURL(src).href);
      assert.equal(text, '{"ok":true}');

      await downloadFile(pathToFileURL(src).href, dst);
      assert.equal(fs.readFileSync(dst, 'utf8'), '{"ok":true}');

      const p = getPaths(tmp);
      assert.equal(p.instanceDir, path.join(tmp, 'instance'));
      assert.equal(getManifestUrl({ manifestUrl: 'file:///tmp/m.json' }), 'file:///tmp/m.json');
      assert.equal(findJavaExecutable(path.join(tmp, 'missing-java')), null);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('Electron security boundaries (AD-1)', () => {
  it('enforces contextIsolation: true, nodeIntegration: false, sandbox: true in main.js', () => {
    const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
    assert.match(mainSrc, /contextIsolation:\s*true/);
    assert.match(mainSrc, /nodeIntegration:\s*false/);
    assert.match(mainSrc, /sandbox:\s*true/);
    assert.match(mainSrc, /requestSingleInstanceLock\(\)/);
    assert.match(mainSrc, /safeStorage/);
    assert.match(mainSrc, /rotateActiveLogIfNeeded/);
  });

  it('preserves config/voicechat, config/jei/world, and config/oculus.properties on update & rolls back cleanly on locked dir swap failure', async () => {
    const tmp = makeTempDir();
    try {
      const instanceDir = path.join(tmp, 'instance');
      const v1 = path.join(tmp, 'v1.zip');
      const sha1 = createZip(v1, {
        'mods/a.jar': 'mod-a',
        'mods/b.jar': 'mod-b',
        'mods/c.jar': 'mod-c',
        'config/voicechat/voicechat-client.toml': 'mic=default\n',
        'config/jei/world/default/bookmarks.json': '[]',
        'config/oculus.properties': 'enableShaders=false\n',
        'config/other.toml': 'v=1\n'
      });

      await applyBundle({ zipPath: v1, expectedSha256: sha1, instanceDir, packVersion: '0.2.1' });

      // Customize player prefs inside config/
      fs.writeFileSync(path.join(instanceDir, 'config', 'voicechat', 'voicechat-client.toml'), 'mic=custom-usb\n');
      fs.writeFileSync(path.join(instanceDir, 'config', 'jei', 'world', 'default', 'bookmarks.json'), '["diamond"]');
      fs.writeFileSync(path.join(instanceDir, 'config', 'oculus.properties'), 'enableShaders=true\nshaderPack=MakeUp.zip\n');

      const v2 = path.join(tmp, 'v2.zip');
      const sha2 = createZip(v2, {
        'mods/d.jar': 'mod-d',
        'config/voicechat/voicechat-client.toml': 'mic=reset-by-bundle\n',
        'config/jei/world/default/bookmarks.json': '[]',
        'config/oculus.properties': 'enableShaders=false\n',
        'config/other.toml': 'v=2\n'
      });

      await applyBundle({ zipPath: v2, expectedSha256: sha2, instanceDir, packVersion: '0.2.2' });

      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'config', 'voicechat', 'voicechat-client.toml'), 'utf8'),
        'mic=custom-usb\n'
      );
      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'config', 'jei', 'world', 'default', 'bookmarks.json'), 'utf8'),
        '["diamond"]'
      );
      assert.equal(
        fs.readFileSync(path.join(instanceDir, 'config', 'oculus.properties'), 'utf8'),
        'enableShaders=true\nshaderPack=MakeUp.zip\n'
      );
      assert.equal(fs.readFileSync(path.join(instanceDir, 'config', 'other.toml'), 'utf8'), 'v=2\n');

      // Simulate Windows locked file during swap of mods/: rename fails EPERM, rmSync deletes 2 mods and fails EBUSY on 3rd
      const v3 = path.join(tmp, 'v3.zip');
      const sha3 = createZip(v3, { 'mods/e.jar': 'mod-e', 'config/other.toml': 'v=3\n' });
      fs.writeFileSync(path.join(instanceDir, 'mods', 'keep1.jar'), 'k1');
      fs.writeFileSync(path.join(instanceDir, 'mods', 'keep2.jar'), 'k2');

      const origRename = fs.renameSync;
      const origRm = fs.rmSync;
      let faultInjected = false;
      fs.renameSync = (src, dest) => {
        if (!faultInjected && path.basename(src) === 'mods' && String(dest).includes('.craft-backup-')) {
          const err = new Error('EPERM: operation not permitted');
          err.code = 'EPERM';
          throw err;
        }
        return origRename(src, dest);
      };
      fs.rmSync = (target, opts) => {
        if (!faultInjected && path.basename(target) === 'mods' && path.dirname(target) === instanceDir) {
          faultInjected = true;
          origRm(path.join(target, 'keep1.jar'), { force: true });
          const err = new Error('EBUSY: resource busy or locked');
          err.code = 'EBUSY';
          throw err;
        }
        return origRm(target, opts);
      };

      try {
        await assert.rejects(
          () => applyBundle({ zipPath: v3, expectedSha256: sha3, instanceDir, packVersion: '0.2.3' }),
          /EBUSY/
        );
      } finally {
        fs.renameSync = origRename;
        fs.rmSync = origRm;
      }

      // All mods prior to failed update must still be intact after rollback!
      assert.equal(fs.readFileSync(path.join(instanceDir, 'mods', 'd.jar'), 'utf8'), 'mod-d');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'mods', 'keep1.jar'), 'utf8'), 'k1');
      assert.equal(fs.readFileSync(path.join(instanceDir, 'mods', 'keep2.jar'), 'utf8'), 'k2');
      assert.equal(readInstalledState(instanceDir).packVersion, '0.2.2');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('encrypts/migrates microsoftAuth with secretCodec and resumes stalled HTTP Range downloads', async () => {
    const tmp = makeTempDir();
    const http = require('http');
    try {
      const cfgPath = path.join(tmp, 'launcher-config.json');
      const fakeCodec = {
        isAvailable: () => true,
        encryptString: (str) => Buffer.from(Buffer.from(str, 'utf8').toString('base64'), 'utf8'),
        decryptString: (buf) => Buffer.from(buf.toString('utf8'), 'base64').toString('utf8')
      };

      // Write plaintext legacy config and verify auto-migration to encrypted field
      fs.writeFileSync(
        cfgPath,
        JSON.stringify({ authMode: 'microsoft', microsoftAuth: { profile: { name: 'Steve' }, mclcAuth: { access_token: 'tok-123' } } })
      );
      const migrated = readUserConfig(cfgPath, fakeCodec);
      assert.equal(migrated.microsoftAuth.profile.name, 'Steve');
      const diskAfterMigrate = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
      assert.equal(diskAfterMigrate.microsoftAuth, undefined);
      assert.equal(typeof diskAfterMigrate.microsoftAuthEncrypted, 'string');

      writeUserConfig(cfgPath, { nick: 'Steve', microsoftAuth: { profile: { name: 'Alex' }, mclcAuth: { access_token: 'tok-456' } } }, fakeCodec);
      assert.equal(readUserConfig(cfgPath, fakeCodec).microsoftAuth.profile.name, 'Alex');

      // HTTP Range resume after simulated mid-stream stall
      const fullPayload = Buffer.from('0123456789'.repeat(100), 'utf8');
      let requestCount = 0;
      const server = http.createServer((req, res) => {
        requestCount += 1;
        const range = req.headers.range;
        if (!range) {
          res.writeHead(200, {
            'Content-Length': fullPayload.length,
            'Accept-Ranges': 'bytes'
          });
          res.write(fullPayload.subarray(0, 400));
          // Leave socket idle after first chunk so stallTimeoutMs triggers without finishing!
        } else {
          const match = /bytes=(\d+)-/.exec(range);
          const start = Number(match[1]);
          const chunk = fullPayload.subarray(start);
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${fullPayload.length - 1}/${fullPayload.length}`,
            'Content-Length': chunk.length,
            'Accept-Ranges': 'bytes'
          });
          res.end(chunk);
        }
      });

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const destFile = path.join(tmp, 'bundle.zip');
      try {
        await assert.rejects(
          () => downloadFile(`http://127.0.0.1:${port}/bundle.zip`, destFile, { stallTimeoutMs: 120 }),
          /sem transferência|abort/i
        );
        assert.equal(fs.existsSync(`${destFile}.part`), true);
        assert.equal(fs.statSync(`${destFile}.part`).size, 400);

        await downloadFile(`http://127.0.0.1:${port}/bundle.zip`, destFile, { stallTimeoutMs: 500 });
        assert.equal(requestCount, 2);
        assert.deepEqual(fs.readFileSync(destFile), fullPayload);
        assert.equal(fs.existsSync(`${destFile}.part`), false);
      } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('uses contextBridge in preload.js without exposing raw ipcRenderer', () => {
    const preloadSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.js'), 'utf8');
    assert.match(preloadSrc, /contextBridge\.exposeInMainWorld\('craftLauncher'/);
    assert.doesNotMatch(preloadSrc, /exposeInMainWorld\([^)]*ipcRenderer/);
  });

  it('redacts OAuth/Minecraft tokens from logs and restricts OAuth popup windows', () => {
    const { redactSensitiveText } = require('../src/core/auth');
    const redacted = redactSensitiveText(
      '[MCLC]: Launching with arguments --username BonazX --accessToken secret.jwt.token --clientToken abc123 Bearer mytoken'
    );
    assert.doesNotMatch(redacted, /secret\.jwt\.token/);
    assert.doesNotMatch(redacted, /abc123/);
    assert.doesNotMatch(redacted, /mytoken/);
    assert.match(redacted, /--accessToken \[REDACTED\]/);
    assert.match(redacted, /--clientToken \[REDACTED\]/);
    assert.match(redacted, /Bearer \[REDACTED\]/);

    const mcSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'minecraft.js'), 'utf8');
    assert.match(mcSrc, /setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/);
    assert.match(mcSrc, /redactSensitiveText/);
  });
});

describe('Server status SLP query', () => {
  it('parses host, host:port, and rejects invalid addresses', () => {
    assert.deepEqual(parseServerAddress('ultra-08.bedhosting.com.br:9003'), {
      host: 'ultra-08.bedhosting.com.br',
      port: 9003
    });
    assert.deepEqual(parseServerAddress('play.example.com'), {
      host: 'play.example.com',
      port: 25565
    });
    assert.equal(parseServerAddress(''), null);
    assert.equal(parseServerAddress('bad host:25565'), null);
    assert.equal(parseServerAddress('host:99999'), null);
  });

  it('reads live online/max players from an SLP TCP server and handles offline ports', async () => {
    const net = require('net');
    const payload = JSON.stringify({
      version: { name: '1.20.1', protocol: 763 },
      players: {
        max: 20,
        online: 2,
        sample: [{ name: 'BonazX' }, { name: 'zTheXSz' }]
      }
    });
    const jsonBuf = Buffer.from(payload, 'utf8');
    const inner = Buffer.concat([writeVarInt(0x00), writeVarInt(jsonBuf.length), jsonBuf]);
    const packet = Buffer.concat([writeVarInt(inner.length), inner]);

    const srv = net.createServer((socket) => {
      socket.once('data', () => {
        socket.write(packet);
      });
    });

    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    const { port } = srv.address();
    try {
      const res = await queryServerStatus(`127.0.0.1:${port}`, { timeoutMs: 1500 });
      assert.equal(res.online, true);
      assert.equal(res.playersOnline, 2);
      assert.equal(res.playersMax, 20);
      assert.deepEqual(res.playerNames, ['BonazX', 'zTheXSz']);
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }

    const offline = await queryServerStatus(`127.0.0.1:${port}`, { timeoutMs: 500 });
    assert.equal(offline.online, false);
  });
});
