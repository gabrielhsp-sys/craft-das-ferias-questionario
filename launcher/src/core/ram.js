'use strict';

const os = require('os');

const MB = 1024 * 1024;
const GB = 1024 * MB;
const OS_RESERVE_MB = 4096;
const LOW_RAM_RESERVE_MB = 2048;
const MIN_FLOOR_MB = 2048;
const MANUAL_MAX_FLOOR_MB = 16384;
const STEP_MB = 256;

function roundDownStep(mb) {
  return Math.max(MIN_FLOOR_MB, Math.floor(mb / STEP_MB) * STEP_MB);
}

/**
 * Computes JVM memory recommendation (safe auto mode) and manual slider bounds.
 *
 * Auto mode defaults:
 * - <= 8 GB total  -> 4096M
 * - 9-12 GB total  -> 5632M (safe ceiling 6144M)
 * - 16 GB total    -> 7168M (7 GB)
 * - >= 24 GB (32G) -> 8192M
 *
 * Manual mode allows allocating up to at least 16384M (16 GB) even if OS reports less
 * (e.g. WSL2 VM or custom setup), flagging `aboveSafeLimit: true` instead of blocking.
 *
 * @param {number} [totalBytes=os.totalmem()]
 * @param {number|null} [manualMb=null]
 */
function calculateRam(totalBytes = os.totalmem(), manualMb = null) {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    throw new RangeError('totalBytes precisa ser um número positivo.');
  }

  const totalMb = Math.floor(totalBytes / MB);
  const totalGb = Number((totalBytes / GB).toFixed(1));
  const headroomMaxMb = roundDownStep(Math.max(MIN_FLOOR_MB, totalMb - OS_RESERVE_MB));
  const lowRamHeadroomMb = roundDownStep(Math.max(MIN_FLOOR_MB, totalMb - LOW_RAM_RESERVE_MB));

  let recommendedMb;
  let safeMaxMb;

  if (totalGb <= 8.5) {
    recommendedMb = Math.min(4096, lowRamHeadroomMb);
    safeMaxMb = Math.min(6144, lowRamHeadroomMb);
  } else if (totalGb <= 11.5) {
    // Laptops with 12 GB physical RAM often expose 10.5–11.5 GB due to iGPU reservation;
    // keep extra headroom so Mesa/OGL and OS do not hit systemd-oomd.
    recommendedMb = 5120;
    safeMaxMb = Math.min(5632, Math.max(4096, headroomMaxMb));
  } else if (totalGb <= 12.5) {
    recommendedMb = 5632;
    safeMaxMb = Math.min(6144, Math.max(4096, headroomMaxMb));
  } else if (totalGb < 24) {
    recommendedMb = 7168;
    safeMaxMb = Math.min(12288, headroomMaxMb);
  } else {
    recommendedMb = 8192;
    safeMaxMb = Math.min(16384, headroomMaxMb);
  }

  if (recommendedMb > safeMaxMb) {
    recommendedMb = safeMaxMb;
  }

  const minMb = MIN_FLOOR_MB;
  const maxMb = Math.max(MANUAL_MAX_FLOOR_MB, roundDownStep(totalMb));

  let allocatedMb = recommendedMb;
  let clamped = false;

  if (manualMb !== null && manualMb !== undefined && manualMb !== '') {
    const parsed = Math.round(Number(manualMb));
    if (Number.isFinite(parsed) && parsed > 0) {
      if (parsed > maxMb) {
        allocatedMb = maxMb;
        clamped = true;
      } else if (parsed < minMb) {
        allocatedMb = minMb;
        clamped = true;
      } else {
        allocatedMb = parsed;
      }
    }
  }

  const xmsMb = Math.min(2048, allocatedMb);
  const aboveSafeLimit = allocatedMb > safeMaxMb;

  return {
    totalBytes,
    totalMb,
    totalGb,
    recommendedMb,
    safeMaxMb,
    minMb,
    maxMb,
    stepMb: STEP_MB,
    allocatedMb,
    xmx: `${allocatedMb}M`,
    xms: `${xmsMb}M`,
    clamped,
    aboveSafeLimit
  };
}

function getJvmArgs(platform = process.platform) {
  const args = [
    '-XX:+UseG1GC',
    '-XX:+ParallelRefProcEnabled',
    '-XX:MaxGCPauseMillis=200',
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+DisableExplicitGC',
    '-XX:+UseStringDeduplication',
    '-XX:SoftRefLRUPolicyMSPerMB=50',
    '-XX:G1NewSizePercent=30',
    '-XX:G1MaxNewSizePercent=40',
    '-XX:G1HeapRegionSize=8M',
    '-XX:G1ReservePercent=20',
    '-XX:InitiatingHeapOccupancyPercent=15',
    '-XX:G1MixedGCLiveThresholdPercent=90',
    '-XX:SurvivorRatio=32'
  ];

  // LWJGL 3.3.1's bundled jemalloc.dll faults on Windows 11 (26100) during Oculus shader reload
  if (platform === 'win32') {
    args.unshift('-Dorg.lwjgl.system.allocator=system');
  }

  return args;
}

/**
 * Returns child-process environment overrides for spawning Java safely.
 * On Linux, capping glibc malloc arenas reduces native RSS growth with Iris Xe / Mesa.
 */
function getJvmEnv(platform = process.platform, baseEnv = process.env) {
  const env = { ...(baseEnv && typeof baseEnv === 'object' ? baseEnv : {}) };
  if (platform === 'linux' && !env.MALLOC_ARENA_MAX) {
    env.MALLOC_ARENA_MAX = '2';
  }
  return env;
}

module.exports = {
  MB,
  GB,
  OS_RESERVE_MB,
  calculateRam,
  getJvmArgs,
  getJvmEnv
};
