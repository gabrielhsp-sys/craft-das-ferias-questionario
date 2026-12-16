'use strict';

const os = require('os');

const MB = 1024 * 1024;
const GB = 1024 * MB;
const OS_RESERVE_MB = 4096;
const MIN_FLOOR_MB = 2048;
const DEFAULT_MIN_MB = 4096;
const STEP_MB = 256;

/**
 * Computes safe JVM memory bounds and recommendation for ATM 9 - No Frills.
 *
 * Rules (AD-4 & plan matrix):
 * - <= 8 GB total  -> 4096M
 * - 9-12 GB total  -> 5632M (safe cap 6144M)
 * - 16 GB total    -> 7168M
 * - >= 24 GB (32G) -> 8192M
 * - Manual override always respects at least 4 GB headroom for the OS (total - 4 GB)
 *   and the tier ceiling for 9-12 GB systems (6144M).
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
  const headroomMaxMb = Math.max(MIN_FLOOR_MB, totalMb - OS_RESERVE_MB);

  let recommendedMb;
  let maxMb;

  if (totalGb <= 8.5) {
    recommendedMb = 4096;
    maxMb = totalMb >= 8192 ? Math.min(4096, headroomMaxMb) : headroomMaxMb;
  } else if (totalGb <= 12.5) {
    recommendedMb = 5632;
    maxMb = Math.min(6144, Math.max(4096, headroomMaxMb));
  } else if (totalGb < 24) {
    recommendedMb = 7168;
    maxMb = Math.min(12288, headroomMaxMb);
  } else {
    recommendedMb = 8192;
    maxMb = Math.min(16384, headroomMaxMb);
  }

  // Ensure recommended never exceeds safe max on very low-RAM machines (< 8 GB)
  if (recommendedMb > maxMb) {
    recommendedMb = maxMb;
  }

  const minMb = Math.min(DEFAULT_MIN_MB, maxMb);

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

  return {
    totalBytes,
    totalMb,
    totalGb,
    recommendedMb,
    minMb,
    maxMb,
    stepMb: STEP_MB,
    allocatedMb,
    xmx: `${allocatedMb}M`,
    xms: `${xmsMb}M`,
    clamped
  };
}

function getJvmArgs() {
  return [
    '-XX:+UseG1GC',
    '-XX:+ParallelRefProcEnabled',
    '-XX:MaxGCPauseMillis=200',
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+DisableExplicitGC',
    '-XX:G1NewSizePercent=30',
    '-XX:G1MaxNewSizePercent=40',
    '-XX:G1HeapRegionSize=8M',
    '-XX:G1ReservePercent=20',
    '-XX:InitiatingHeapOccupancyPercent=15',
    '-XX:G1MixedGCLiveThresholdPercent=90',
    '-XX:SurvivorRatio=32'
  ];
}

module.exports = {
  MB,
  GB,
  OS_RESERVE_MB,
  calculateRam,
  getJvmArgs
};
