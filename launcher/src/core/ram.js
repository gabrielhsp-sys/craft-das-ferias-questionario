'use strict';

const os = require('os');

const MB = 1024 * 1024;
const GB = 1024 * MB;
const OS_RESERVE_MB = 4096;
const LOW_RAM_RESERVE_MB = 2048;
const MIN_FLOOR_MB = 2048;
const STEP_MB = 256;

function roundDownStep(mb) {
  return Math.max(MIN_FLOOR_MB, Math.floor(mb / STEP_MB) * STEP_MB);
}

/**
 * Computes safe JVM memory bounds and recommendation for ATM 9 - No Frills.
 *
 * Rules (AD-4 & plan matrix):
 * - <= 8 GB total  -> 4096M (on VMs like WSL2 ~7.7 GB, keeps 2 GB OS reserve so slider stays usable)
 * - 9-12 GB total  -> 5632M (safe cap 6144M)
 * - 16 GB total    -> 7168M (7 GB)
 * - >= 24 GB (32G) -> 8192M
 * - Manual override respects OS headroom and never locks minMb === maxMb.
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
  let maxMb;

  if (totalGb <= 8.5) {
    recommendedMb = Math.min(4096, lowRamHeadroomMb);
    maxMb = Math.min(6144, lowRamHeadroomMb);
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

  if (recommendedMb > maxMb) {
    recommendedMb = maxMb;
  }

  const minMb = Math.min(MIN_FLOOR_MB, maxMb);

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
