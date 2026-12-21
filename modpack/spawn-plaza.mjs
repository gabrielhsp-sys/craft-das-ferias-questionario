#!/usr/bin/env node

/**
 * Wraps a JSON string in SNBT single quotes, escaping backslashes and single quotes
 * so Minecraft's SNBT parser hands intact JSON escapes to the text component parser.
 *
 * @param {string} jsonStr
 * @returns {string}
 */
export function escapeSnbtSingleQuoted(jsonStr) {
  const escaped = jsonStr.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return `'${escaped}'`;
}

/** Deterministic spatial hash in [0, 1) for natural organic block variation. */
function hash3(x, y, z, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + salt * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 10000) / 10000;
}

function pickPalette(x, y, z, entries) {
  const r = hash3(x, y, z);
  let acc = 0;
  for (const [block, weight] of entries) {
    acc += weight;
    if (r < acc) return block;
  }
  return entries[entries.length - 1][0];
}

const STONE_RUIN_FLOOR = [
  ['minecraft:stone_bricks', 0.28],
  ['minecraft:mossy_stone_bricks', 0.24],
  ['minecraft:cracked_stone_bricks', 0.14],
  ['minecraft:cobbled_deepslate', 0.14],
  ['minecraft:deepslate_bricks', 0.10],
  ['minecraft:tuff', 0.10]
];

const STONE_INNER_ALTAR = [
  ['minecraft:polished_andesite', 0.34],
  ['minecraft:deepslate_tiles', 0.24],
  ['minecraft:mossy_stone_bricks', 0.18],
  ['minecraft:cracked_deepslate_bricks', 0.14],
  ['minecraft:stone_bricks', 0.10]
];

const POND_BED_PALETTE = [
  ['minecraft:sand', 0.35],
  ['minecraft:clay', 0.22],
  ['minecraft:moss_block', 0.18],
  ['minecraft:gravel', 0.15],
  ['minecraft:cobbled_deepslate', 0.10]
];

const UNDERWATER_PILLAR_PALETTE = [
  ['minecraft:cobbled_deepslate', 0.42],
  ['minecraft:mossy_cobblestone', 0.34],
  ['minecraft:stone_bricks', 0.24]
];

const RUIN_PILLAR_PALETTE = [
  ['minecraft:cobbled_deepslate', 0.30],
  ['minecraft:deepslate_bricks', 0.25],
  ['minecraft:mossy_stone_bricks', 0.25],
  ['minecraft:cracked_deepslate_bricks', 0.20]
];

const ARCH_LEAF_PALETTE = [
  ['minecraft:oak_leaves[persistent=true]', 0.48],
  ['minecraft:azalea_leaves[persistent=true]', 0.30],
  ['minecraft:flowering_azalea_leaves[persistent=true]', 0.14],
  ['minecraft:moss_block', 0.08]
];

/**
 * Minimal voxel grid that compiles solid blocks via greedy 3D cuboid merging
 * while keeping delicate foliage/props/NBT blocks in explicit pass ordering.
 */
class VoxelScene {
  constructor() {
    this.solids = new Map();
    this.details = [];
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  setSolid(x, y, z, block) {
    this.solids.set(this.key(x, y, z), { x, y, z, block });
  }

  hasSolid(x, y, z) {
    const entry = this.solids.get(this.key(x, y, z));
    return Boolean(entry && entry.block !== 'minecraft:air' && entry.block !== 'minecraft:water');
  }

  getSolid(x, y, z) {
    return this.solids.get(this.key(x, y, z))?.block ?? null;
  }

  addDetail(x, y, z, block, phase = 1) {
    this.details.push({ x, y, z, block, phase });
  }

  /**
   * Greedy 3D axis-aligned cuboid merge over identical solid blocks.
   */
  compile() {
    const byBlock = new Map();
    for (const { x, y, z, block } of this.solids.values()) {
      if (!byBlock.has(block)) byBlock.set(block, new Set());
      byBlock.get(block).add(this.key(x, y, z));
    }

    const cmds = [];
    // Order air -> pond/water -> solids so water fills cleanly without holes
    const orderedBlocks = [...byBlock.keys()].sort((a, b) => {
      const rank = (blk) => (blk === 'minecraft:air' ? 0 : blk === 'minecraft:water' ? 1 : 2);
      return rank(a) - rank(b);
    });

    for (const block of orderedBlocks) {
      const remaining = byBlock.get(block);
      const coords = [...remaining].map((k) => k.split(',').map(Number));
      coords.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);

      for (const [sx, sy, sz] of coords) {
        if (!remaining.has(`${sx},${sy},${sz}`)) continue;

        let ex = sx;
        while (remaining.has(`${ex + 1},${sy},${sz}`)) ex++;

        let ez = sz;
        expandZ: while (true) {
          for (let x = sx; x <= ex; x++) {
            if (!remaining.has(`${x},${sy},${ez + 1}`)) break expandZ;
          }
          ez++;
        }

        let ey = sy;
        expandY: while (true) {
          for (let z = sz; z <= ez; z++) {
            for (let x = sx; x <= ex; x++) {
              if (!remaining.has(`${x},${ey + 1},${z}`)) break expandY;
            }
          }
          ey++;
        }

        for (let y = sy; y <= ey; y++) {
          for (let z = sz; z <= ez; z++) {
            for (let x = sx; x <= ex; x++) {
              remaining.delete(`${x},${y},${z}`);
            }
          }
        }

        if (sx === ex && sy === ey && sz === ez) {
          cmds.push(`setblock ${sx} ${sy} ${sz} ${block}`);
        } else {
          cmds.push(`fill ${sx} ${sy} ${sz} ${ex} ${ey} ${ez} ${block}`);
        }
      }
    }

    // Deduplicate details on same coordinate (last wins per phase, lower phases placed first)
    const dedup = new Map();
    for (const d of this.details) {
      dedup.set(`${d.x},${d.y},${d.z}`, d);
    }
    const sortedDetails = [...dedup.values()].sort((a, b) => a.phase - b.phase);
    for (const d of sortedDetails) {
      cmds.push(`setblock ${d.x} ${d.y} ${d.z} ${d.block}`);
    }

    return cmds;
  }
}

/**
 * Builds the `craft_guia:construir_praca` function:
 * "Santuario Aquatico das Ferias" (Option 4 Fusion) centered at (0, 62..65, 0) over water (y=62).
 *
 * @returns {string}
 */
export function buildSpawnPlazaMcfunction() {
  const scene = new VoxelScene();
  const waterY = 62;

  // 1. Circular organic lagoon & wavy mossy shore around (0, 0)
  for (let x = -14; x <= 14; x++) {
    for (let z = -14; z <= 14; z++) {
      const r = Math.hypot(x, z);
      const angle = Math.atan2(z, x);
      const wave = Math.sin(angle * 5) * 0.7 + Math.cos(angle * 3 + 0.8) * 0.6;
      const effR = r + wave * 0.55;

      // Clear volume above water inside main footprint (covers all outer terraces cleanly)
      if (r <= 13.8) {
        for (let y = 63; y <= 84; y++) {
          scene.setSolid(x, y, z, 'minecraft:air');
        }
      }

      // Organic lagoon bed & shallow reef at water surface y=62 (blends cleanly into surrounding ocean)
      if (effR <= 11.4) {
        scene.setSolid(x, 60, z, pickPalette(x, 60, z, POND_BED_PALETTE));
        scene.setSolid(x, 61, z, 'minecraft:water');
        scene.setSolid(x, 62, z, 'minecraft:water');
      }
    }
  }

  // 2. Central sanctuary island (r <= 4.3 at y=63, raised altar r <= 2.4 at y=64)
  for (let x = -5; x <= 5; x++) {
    for (let z = -5; z <= 5; z++) {
      const r = Math.hypot(x, z);
      const angle = Math.atan2(z, x);
      const edgeNoise = Math.sin(angle * 4 + 0.5) * 0.35;
      if (r + edgeNoise <= 4.25) {
        for (let y = 55; y <= 62; y++) {
          scene.setSolid(x, y, z, pickPalette(x, y, z, UNDERWATER_PILLAR_PALETTE));
        }
        const isEdge = r + edgeNoise > 3.35;
        const rimBlock =
          isEdge && hash3(x, 63, z, 7) < 0.42
            ? 'minecraft:moss_block'
            : pickPalette(x, 63, z, STONE_RUIN_FLOOR);
        scene.setSolid(x, 63, z, rimBlock);
      }

      if (r <= 2.35) {
        scene.setSolid(x, 64, z, pickPalette(x, 64, z, STONE_INNER_ALTAR));
      }
    }
  }

  // Altar centerpiece: chiseled deepslate + Waystone + step accents
  scene.setSolid(0, 64, 0, 'minecraft:chiseled_deepslate');
  scene.addDetail(0, 65, 0, 'waystones:waystone[facing=south,half=lower]', 2);
  scene.addDetail(0, 66, 0, 'waystones:waystone[facing=south,half=upper]', 2);
  scene.addDetail(0, 64, 3, 'minecraft:deepslate_brick_stairs[facing=north]', 1);
  scene.addDetail(0, 64, -3, 'minecraft:deepslate_brick_stairs[facing=south]', 1);
  scene.addDetail(3, 64, 0, 'minecraft:deepslate_brick_stairs[facing=west]', 1);
  scene.addDetail(-3, 64, 0, 'minecraft:deepslate_brick_stairs[facing=east]', 1);

  for (const [cx, cz] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2]
  ]) {
    scene.addDetail(cx, 64, cz, 'minecraft:deepslate_brick_wall', 1);
    scene.addDetail(cx, 65, cz, 'chipped:checkered_iron_lantern[hanging=false,waterlogged=false]', 2);
  }

  // Moss carpets & small ferns on the central island edge
  for (const [mx, mz] of [
    [-3, -1],
    [3, 1],
    [-1, 3],
    [1, -3],
    [-3, 2],
    [2, -3]
  ]) {
    scene.addDetail(mx, 64, mz, 'minecraft:moss_carpet', 2);
  }

  // 3. Four curved wooden bridges (N, S, E, W)
  const addBridgeSpan = (axis, sign) => {
    for (let d = 4; d <= 8; d++) {
      for (let w = -1; w <= 1; w++) {
        const x = axis === 'x' ? sign * d : w;
        const z = axis === 'z' ? sign * d : w;
        // Arch: inner edges y=63 solid/slab, mid-span d=5..7 slightly raised slab/plank
        if (d === 4 || d === 8) {
          scene.setSolid(x, 63, z, hash3(x, 63, z, 11) < 0.7 ? 'minecraft:spruce_planks' : 'minecraft:oak_planks');
        } else if (w === 0) {
          scene.setSolid(x, 63, z, 'minecraft:spruce_planks');
          scene.addDetail(x, 64, z, 'minecraft:spruce_slab[type=bottom]', 1);
        } else {
          scene.setSolid(x, 63, z, 'minecraft:spruce_planks');
          scene.addDetail(x, 64, z, 'minecraft:spruce_slab[type=bottom]', 1);
        }
      }

      // Submerged bridge pilings & lantern posts at d=4 and d=8
      if (d === 4 || d === 8) {
        for (const side of [-2, 2]) {
          const px = axis === 'x' ? sign * d : side;
          const pz = axis === 'z' ? sign * d : side;
          for (let y = 55; y <= 63; y++) {
            scene.setSolid(px, y, pz, 'minecraft:stripped_spruce_log[axis=y]');
          }
          if (d === 8) {
            scene.addDetail(px, 64, pz, 'minecraft:spruce_fence', 1);
            scene.addDetail(px, 65, pz, 'minecraft:lantern[hanging=false]', 2);
          } else {
            scene.addDetail(px, 64, pz, 'minecraft:spruce_trapdoor[facing=north,half=top,open=false]', 1);
          }
        }
      }
    }
  };
  addBridgeSpan('z', 1); // South
  addBridgeSpan('z', -1); // North
  addBridgeSpan('x', 1); // East
  addBridgeSpan('x', -1); // West

  // 4. Four organic outer functional terraces (S=Reception/Notice, E=Dummy/Craft, W=Campfire/Rest, N=Mirante/Globe)
  const buildTerraceBase = (cx, cz, radius = 2.7) => {
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const x = cx + dx;
        const z = cz + dz;
        const dist = Math.hypot(dx, dz);
        if (dist <= radius + (hash3(x, 63, z, 19) - 0.5) * 0.45) {
          for (let y = 55; y <= 62; y++) {
            scene.setSolid(x, y, z, pickPalette(x, y, z, UNDERWATER_PILLAR_PALETTE));
          }
          const isOuter = dist > radius - 0.8;
          const blk =
            isOuter && hash3(x, 63, z, 23) < 0.55
              ? 'minecraft:moss_block'
              : hash3(x, 63, z, 29) < 0.45
                ? 'minecraft:spruce_planks'
                : pickPalette(x, 63, z, STONE_RUIN_FLOOR);
          scene.setSolid(x, 63, z, blk);
        }
      }
    }
  };

  // --- North Terrace (0, -11): Covered Notice Kiosk, Notice Board, Goals Signs, Post Box, Community Chest ---
  // Back wall faces open water (-Z North); open front faces South (+Z) toward Waystone & mainland shore!
  buildTerraceBase(0, -11, 2.85);
  for (let x = -2; x <= 2; x++) {
    for (let z = -12; z <= -9; z++) {
      scene.setSolid(x, 63, z, pickPalette(x, 63, z, STONE_RUIN_FLOOR));
    }
  }
  // Kiosk back pillars & wall at z=-12
  for (let y = 64; y <= 67; y++) {
    scene.setSolid(-2, y, -12, 'minecraft:stripped_spruce_log[axis=y]');
    scene.setSolid(2, y, -12, 'minecraft:stripped_spruce_log[axis=y]');
  }
  for (let x = -1; x <= 1; x++) {
    scene.setSolid(x, 64, -12, 'minecraft:spruce_planks');
    scene.setSolid(x, 65, -12, 'minecraft:spruce_planks');
  }
  // Roof overhang opening toward South (+Z)
  for (let x = -2; x <= 2; x++) {
    scene.addDetail(x, 67, -11, 'minecraft:deepslate_tile_stairs[facing=north,half=bottom]', 1);
    scene.setSolid(x, 67, -12, hash3(x, 67, -12, 31) < 0.4 ? 'minecraft:moss_block' : 'minecraft:spruce_planks');
    scene.addDetail(x, 68, -12, hash3(x, 68, -12, 37) < 0.45 ? 'minecraft:moss_carpet' : 'minecraft:deepslate_tile_slab[type=bottom]', 2);
  }
  scene.addDetail(-2, 66, -11, 'minecraft:lantern[hanging=true]', 2);
  scene.addDetail(2, 66, -11, 'minecraft:lantern[hanging=true]', 2);

  // Notice Board + Written Book in center of kiosk (facing south toward spawn & mainland)
  const boardBook = escapeSnbtSingleQuoted(
    JSON.stringify([
      { text: 'MURAL DA PRACA\n\n', bold: true, color: 'dark_green' },
      { text: '• Guia: /trigger guia\n• Voz: tecla V\n• Skin: /skin set mojang <nick>\n• URL: /skin set web classic "<url>"\n• TP: /tpa, /sethome, /rtp\n\n', color: 'black' },
      { text: 'METAS DO SERVER:\n1. Cataclysm\n2. Twilight Forest\n3. Mowzie\'s Mobs\n4. Allthemodium\n5. ATM Star!', color: 'dark_purple' }
    ])
  );
  scene.addDetail(
    0,
    64,
    -11,
    `supplementaries:notice_board[facing=south,has_book=true]{Items:[{Slot:0b,id:"minecraft:written_book",Count:1b,tag:{title:"Mural das Ferias",author:"Craft das Ferias",pages:[${boardBook}]}}]}`,
    3
  );

  // Flanking glowing spruce wall signs facing South (+Z)
  scene.addDetail(
    -1,
    64,
    -11,
    `minecraft:spruce_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"white",messages:[${escapeSnbtSingleQuoted(
      JSON.stringify({ text: 'CRAFT DAS FERIAS', bold: true, color: 'green' })
    )},${escapeSnbtSingleQuoted(JSON.stringify({ text: '/trigger guia' }))},${escapeSnbtSingleQuoted(
      JSON.stringify({ text: '/skin set mojang' })
    )},${escapeSnbtSingleQuoted(JSON.stringify({ text: '/tpa  /home  /rtp' }))}]}}`,
    3
  );
  scene.addDetail(
    1,
    64,
    -11,
    `minecraft:spruce_wall_sign[facing=south]{front_text:{has_glowing_text:1b,color:"white",messages:[${escapeSnbtSingleQuoted(
      JSON.stringify({ text: '== METAS SERVER ==', bold: true, color: 'gold' })
    )},${escapeSnbtSingleQuoted(JSON.stringify({ text: '1. Cataclysm' }))},${escapeSnbtSingleQuoted(
      JSON.stringify({ text: "2. Twilight & Mowzie's" })
    )},${escapeSnbtSingleQuoted(JSON.stringify({ text: '3. ATM Star!', color: 'light_purple' }))}]}}`,
    3
  );

  // Mighty Mail Post Box & Community Chest on kiosk sides (facing South)
  scene.addDetail(2, 64, -10, 'mighty_mail:post_box[facing=south]', 2);
  scene.addDetail(
    -2,
    64,
    -10,
    'minecraft:chest[facing=south]{CustomName:\'{"text":"Bau Comunitario"}\',Items:[{Slot:0b,id:"minecraft:bread",Count:32b},{Slot:1b,id:"minecraft:cooked_beef",Count:16b},{Slot:2b,id:"minecraft:torch",Count:64b},{Slot:3b,id:"minecraft:oak_boat",Count:4b},{Slot:4b,id:"minecraft:white_bed",Count:4b},{Slot:5b,id:"minecraft:stone_pickaxe",Count:1b},{Slot:6b,id:"minecraft:stone_axe",Count:1b},{Slot:7b,id:"camera:camera",Count:2b}]}',
    2
  );
  scene.addDetail(-2, 64, -11, 'minecraft:barrel[facing=south]', 2);
  scene.addDetail(2, 64, -11, 'supplementaries:flower_box[facing=south,face=floor]', 2);

  // --- East Terrace (11, 0): Target Dummy & Workbench ---
  buildTerraceBase(11, 0, 2.55);
  scene.addDetail(11, 64, -1, 'minecraft:crafting_table', 2);
  scene.addDetail(11, 64, 1, 'minecraft:anvil[facing=south]', 2);
  scene.addDetail(12, 64, -1, 'minecraft:barrel[facing=west]', 2);
  scene.addDetail(12, 64, 1, 'minecraft:spruce_fence', 1);
  scene.addDetail(12, 65, 1, 'minecraft:lantern[hanging=false]', 2);

  // --- West Terrace (-11, 0): Cozy Campfire & Handcrafted Benches ---
  buildTerraceBase(-11, 0, 2.65);
  scene.addDetail(-10, 64, 0, 'minecraft:campfire[lit=true]', 2);
  scene.addDetail(-11, 64, -1, 'handcrafted:bench[facing=east,shape=left,waterlogged=false]', 2);
  scene.addDetail(-11, 64, 0, 'handcrafted:bench[facing=east,shape=right,waterlogged=false]', 2);
  scene.addDetail(-11, 64, 2, 'supplementaries:urn', 2);
  scene.addDetail(-10, 64, -2, 'minecraft:spruce_fence', 1);
  scene.addDetail(-10, 65, -2, 'minecraft:lantern[hanging=false]', 2);

  // --- South Terrace (0, 11): Open Mainland Entry & Side Globe Pedestal ---
  buildTerraceBase(0, 11, 2.55);
  scene.addDetail(-2, 64, 11, 'supplementaries:pedestal[up=true,down=false]', 2);
  scene.addDetail(-2, 65, 11, 'supplementaries:globe[facing=north]', 3);
  scene.addDetail(2, 64, 11, 'minecraft:flowering_azalea', 2);
  scene.addDetail(-1, 64, 12, 'minecraft:azalea', 2);

  // 5. Diagonal Ruined Mossy Pillars + Floating Monoliths (Refs 2 & 3)
  const ruins = [
    { x: -7, z: -7, h: 68, floatY: 73 },
    { x: 7, z: -7, h: 69, floatY: 74 },
    { x: -7, z: 7, h: 67, floatY: 72 },
    { x: 7, z: 7, h: 70, floatY: 75 }
  ];
  for (const r of ruins) {
    // Base rocky mound emerging from pond
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) + Math.abs(dz) <= 2) {
          for (let y = 55; y <= 63; y++) {
            scene.setSolid(r.x + dx, y, r.z + dz, pickPalette(r.x + dx, y, r.z + dz, RUIN_PILLAR_PALETTE));
          }
        }
      }
    }
    // Broken pillar shaft
    for (let y = 64; y <= r.h; y++) {
      scene.setSolid(r.x, y, r.z, pickPalette(r.x, y, r.z, RUIN_PILLAR_PALETTE));
    }
    // Moss cap + glowing accent + vines
    scene.addDetail(r.x, r.h + 1, r.z, 'minecraft:moss_carpet', 2);
    scene.setSolid(r.x + (r.x > 0 ? -1 : 1), 64, r.z, 'minecraft:moss_block');
    scene.addDetail(r.x + (r.x > 0 ? -1 : 1), 65, r.z, 'minecraft:azalea', 2);
    scene.addDetail(r.x, 65, r.z + (r.z > 0 ? -1 : 1), 'supplementaries:sconce_wall[facing=' + (r.z > 0 ? 'north' : 'south') + ',lit=true]', 3);

    // Floating ancient rune monolith shard above the ruin!
    scene.setSolid(r.x, r.floatY, r.z, 'minecraft:cobbled_deepslate');
    scene.setSolid(r.x, r.floatY + 1, r.z, 'minecraft:cracked_deepslate_bricks');
    scene.addDetail(r.x, r.floatY - 1, r.z, 'minecraft:amethyst_cluster[facing=down]', 3);
    scene.addDetail(r.x, r.floatY + 2, r.z, 'minecraft:lantern[hanging=false]', 3);
  }

  // 6. Signature Botanical Crossed Arches (NE-SW & NW-SE) + Hanging Lantern Chandelier (Refs 1 & 4)
  const archSpan = 6;
  const leafAnchorPoints = [];
  for (const diagSign of [-1, 1]) {
    for (let i = -archSpan; i <= archSpan; i += 0.25) {
      const x = Math.round(i);
      const z = Math.round(i * diagSign);
      const t = i / archSpan; // -1 .. 1
      const archY = Math.round(63 + 12 * (1 - t * t)); // rises smoothly from 63 to 75

      // Trunk anchors near base
      if (Math.abs(i) >= 5.2) {
        for (let y = 63; y <= archY; y++) {
          scene.setSolid(x, y, z, 'minecraft:stripped_spruce_log[axis=y]');
        }
      }

      // Organic volumetric leaf rib around arch curve
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = 0; oy <= 1; oy++) {
          for (let oz = -1; oz <= 1; oz++) {
            const d = Math.abs(ox) + Math.abs(oy) + Math.abs(oz);
            if (d <= 1 || (d === 2 && hash3(x + ox, archY + oy, z + oz, 41) < 0.45)) {
              const bx = x + ox;
              const by = archY + oy;
              const bz = z + oz;
              // Keep top ridge center clean for hanging chandelier at (0,75,0)
              if (bx === 0 && bz === 0 && by <= 74) continue;
              const leafBlock = pickPalette(bx, by, bz, ARCH_LEAF_PALETTE);
              scene.setSolid(bx, by, bz, leafBlock);
              if (oy === 0 && by >= 68 && (Math.abs(bx) + Math.abs(bz) >= 2)) {
                leafAnchorPoints.push([bx, by, bz, leafBlock]);
              }
            }
          }
        }
      }
    }
  }

  // Hang glow berries & spore blossoms cleanly from mossy arch undersides where air exists below
  const placedVines = new Set();
  for (const [bx, by, bz, blk] of leafAnchorPoints) {
    const k = `${bx},${bz}`;
    if (placedVines.has(k)) continue;
    if (scene.hasSolid(bx, by - 1, bz)) continue;
    const h = hash3(bx, by, bz, 53);
    if (h < 0.16 && by >= 70) {
      placedVines.add(k);
      // Spore blossom needs solid block above -> ensure moss_block anchor
      if (h < 0.045) {
        scene.setSolid(bx, by, bz, 'minecraft:moss_block');
        scene.addDetail(bx, by - 1, bz, 'minecraft:spore_blossom', 3);
      } else {
        scene.setSolid(bx, by, bz, blk === 'minecraft:moss_block' ? blk : 'minecraft:moss_block');
        if (by >= 72 && h < 0.10 && !scene.hasSolid(bx, by - 2, bz)) {
          scene.addDetail(bx, by - 1, bz, 'minecraft:cave_vines_plant[berries=true]', 2);
          scene.addDetail(bx, by - 2, bz, 'minecraft:cave_vines[berries=true]', 3);
        } else {
          scene.addDetail(bx, by - 1, bz, 'minecraft:cave_vines[berries=true]', 3);
        }
      }
    }
  }

  // Hanging centerpiece chandelier right above Waystone (0, 75 -> 70, 0)
  scene.setSolid(0, 75, 0, 'minecraft:stripped_spruce_log[axis=y]');
  scene.setSolid(0, 74, 0, 'minecraft:moss_block');
  scene.addDetail(0, 73, 0, 'minecraft:chain[axis=y]', 1);
  scene.addDetail(0, 72, 0, 'minecraft:chain[axis=y]', 1);
  scene.setSolid(0, 71, 0, 'minecraft:shroomlight');
  scene.addDetail(0, 71, -1, 'minecraft:spruce_trapdoor[facing=north,half=bottom,open=true]', 2);
  scene.addDetail(0, 71, 1, 'minecraft:spruce_trapdoor[facing=south,half=bottom,open=true]', 2);
  scene.addDetail(-1, 71, 0, 'minecraft:spruce_trapdoor[facing=west,half=bottom,open=true]', 2);
  scene.addDetail(1, 71, 0, 'minecraft:spruce_trapdoor[facing=east,half=bottom,open=true]', 2);
  scene.addDetail(0, 70, 0, 'chipped:checkered_iron_lantern[hanging=true,waterlogged=false]', 3);

  // 7. Pond life: lily pads, big lotus lily pads, underwater sea pickles & seagrass, edge bamboo/cane
  for (let x = -11; x <= 11; x++) {
    for (let z = -11; z <= 11; z++) {
      const r = Math.hypot(x, z);
      if (r < 4.8 || r > 9.4) continue;
      // Keep away from bridges & diagonal ruin mounds
      if (Math.abs(x) <= 2 || Math.abs(z) <= 2) continue;
      if (Math.abs(Math.abs(x) - 7) <= 1 && Math.abs(Math.abs(z) - 7) <= 1) continue;

      const h = hash3(x, 62, z, 67);
      if (h < 0.08) {
        scene.addDetail(x, 61, z, 'minecraft:sea_pickle[pickles=2,waterlogged=true]', 2);
      } else if (h < 0.24) {
        scene.addDetail(x, 61, z, 'minecraft:seagrass', 2);
      }

      if (h >= 0.84 && h < 0.94) {
        scene.addDetail(x, 63, z, h > 0.905 ? 'chipped:big_flower_lily_pad' : 'minecraft:lily_pad', 2);
      }
    }
  }

  // Small mossy sandbar islets with bamboo clusters near the 4 diagonal lagoons
  for (const [bx, bz] of [
    [-9, -9],
    [9, -9],
    [-9, 9],
    [9, 9]
  ]) {
    for (let y = 55; y <= 61; y++) {
      scene.setSolid(bx, y, bz, 'minecraft:mossy_cobblestone');
    }
    scene.setSolid(bx, 62, bz, 'minecraft:grass_block');
    scene.addDetail(bx, 63, bz, 'minecraft:bamboo[age=0,leaves=small,stage=0]', 2);
    scene.addDetail(bx, 64, bz, 'minecraft:bamboo[age=0,leaves=large,stage=0]', 3);
  }

  const cmds = [
    'forceload add -16 -16 16 16',
    ...scene.compile(),
    'kill @e[type=dummmmmmy:target_dummy,tag=craft_praca_dummy]',
    'summon dummmmmmy:target_dummy 10.5 64 0.5 {Tags:["craft_praca_dummy"],PersistenceRequired:1b,CustomName:\'{"text":"Boneco de Treino"}\',CustomNameVisible:1b,Rotation:[90.0f,0.0f]}',
    'setworldspawn 0 65 2 180',
    'gamerule spawnRadius 0',
    'forceload remove -16 -16 16 16',
    'tellraw @a [{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Santuario de Spawn construido em (0, 65, 0)!","color":"green"}]'
  ];

  return cmds.map((c) => `execute in minecraft:overworld run ${c}`).join('\n') + '\n';
}

/**
 * Builds `craft_guia:limpar_praca_antiga` to erase the old 9x9 plaza box at (0, 71, 32).
 *
 * @returns {string}
 */
export function buildCleanupOldPlazaMcfunction() {
  const replaceBlocks = [
    'minecraft:stone_bricks',
    'minecraft:polished_andesite',
    'minecraft:oak_planks',
    'minecraft:chiseled_stone_bricks',
    'minecraft:stone_brick_stairs',
    'minecraft:stripped_oak_log',
    'minecraft:oak_slab',
    'minecraft:oak_fence',
    'minecraft:lantern',
    'minecraft:oak_stairs',
    'minecraft:crafting_table',
    'minecraft:campfire',
    'minecraft:chest',
    'minecraft:oak_wall_sign',
    'waystones:waystone'
  ];
  const cmds = [
    'forceload add -16 16 16 48',
    'kill @e[type=dummmmmmy:target_dummy,tag=craft_praca_dummy]',
    'fill -5 71 27 5 77 37 minecraft:air',
    ...replaceBlocks.map((b) => `fill -5 63 27 5 70 37 minecraft:air replace ${b}`),
    'forceload remove -16 16 16 48',
    'tellraw @a [{"text":"[Craft das Ferias] ","color":"gold","bold":true},{"text":"Praca antiga em (0, 71, 32) removida.","color":"yellow"}]'
  ];
  return cmds.map((c) => `execute in minecraft:overworld run ${c}`).join('\n') + '\n';
}
