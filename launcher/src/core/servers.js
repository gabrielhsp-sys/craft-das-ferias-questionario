'use strict';

const fs = require('fs');
const path = require('path');

// Minecraft uncompressed NBT tag type IDs
const TAG_END = 0;
const TAG_BYTE = 1;
const TAG_SHORT = 2;
const TAG_INT = 3;
const TAG_LONG = 4;
const TAG_FLOAT = 5;
const TAG_DOUBLE = 6;
const TAG_BYTE_ARRAY = 7;
const TAG_STRING = 8;
const TAG_LIST = 9;
const TAG_COMPOUND = 10;
const TAG_INT_ARRAY = 11;
const TAG_LONG_ARRAY = 12;

function writeString(bufs, str) {
  const data = Buffer.from(String(str), 'utf8');
  const len = Buffer.alloc(2);
  len.writeUInt16BE(data.length, 0);
  bufs.push(len, data);
}

function encodeServersDat(servers) {
  const bufs = [];
  // Root TAG_Compound("")
  bufs.push(Buffer.from([TAG_COMPOUND]));
  writeString(bufs, '');

  // TAG_List("servers") of TAG_Compound
  bufs.push(Buffer.from([TAG_LIST]));
  writeString(bufs, 'servers');
  bufs.push(Buffer.from([TAG_COMPOUND]));

  const count = Buffer.alloc(4);
  count.writeInt32BE(servers.length, 0);
  bufs.push(count);

  for (const srv of servers) {
    // TAG_String("name")
    bufs.push(Buffer.from([TAG_STRING]));
    writeString(bufs, 'name');
    writeString(bufs, srv.name || 'Craft das Férias');

    // TAG_String("ip")
    bufs.push(Buffer.from([TAG_STRING]));
    writeString(bufs, 'ip');
    writeString(bufs, srv.ip || '');

    if (typeof srv.icon === 'string' && srv.icon.length > 0) {
      bufs.push(Buffer.from([TAG_STRING]));
      writeString(bufs, 'icon');
      writeString(bufs, srv.icon);
    }

    if (srv.acceptTextures !== undefined) {
      bufs.push(Buffer.from([TAG_BYTE]));
      writeString(bufs, 'acceptTextures');
      bufs.push(Buffer.from([srv.acceptTextures ? 1 : 0]));
    }

    if (srv.hidden !== undefined) {
      bufs.push(Buffer.from([TAG_BYTE]));
      writeString(bufs, 'hidden');
      bufs.push(Buffer.from([srv.hidden ? 1 : 0]));
    }

    bufs.push(Buffer.from([TAG_END]));
  }

  // Root TAG_End
  bufs.push(Buffer.from([TAG_END]));
  return Buffer.concat(bufs);
}

function decodeServersDat(buffer) {
  let offset = 0;

  function readByte() {
    const v = buffer.readInt8(offset);
    offset += 1;
    return v;
  }
  function readUShort() {
    const v = buffer.readUInt16BE(offset);
    offset += 2;
    return v;
  }
  function readInt() {
    const v = buffer.readInt32BE(offset);
    offset += 4;
    return v;
  }
  function readString() {
    const len = readUShort();
    const s = buffer.toString('utf8', offset, offset + len);
    offset += len;
    return s;
  }

  function readPayload(type) {
    switch (type) {
      case TAG_BYTE:
        return readByte();
      case TAG_SHORT: {
        const v = buffer.readInt16BE(offset);
        offset += 2;
        return v;
      }
      case TAG_INT:
        return readInt();
      case TAG_LONG: {
        offset += 8;
        return 0;
      }
      case TAG_FLOAT: {
        const v = buffer.readFloatBE(offset);
        offset += 4;
        return v;
      }
      case TAG_DOUBLE: {
        const v = buffer.readDoubleBE(offset);
        offset += 8;
        return v;
      }
      case TAG_BYTE_ARRAY: {
        const len = readInt();
        offset += len;
        return null;
      }
      case TAG_STRING:
        return readString();
      case TAG_LIST: {
        const elemType = readByte();
        const len = readInt();
        const arr = [];
        for (let i = 0; i < len; i++) {
          arr.push(readPayload(elemType));
        }
        return arr;
      }
      case TAG_COMPOUND: {
        const obj = {};
        while (offset < buffer.length) {
          const childType = readByte();
          if (childType === TAG_END) break;
          const childName = readString();
          obj[childName] = readPayload(childType);
        }
        return obj;
      }
      case TAG_INT_ARRAY: {
        const len = readInt();
        offset += len * 4;
        return null;
      }
      case TAG_LONG_ARRAY: {
        const len = readInt();
        offset += len * 8;
        return null;
      }
      default:
        throw new Error(`Tag NBT desconhecida: ${type}`);
    }
  }

  if (!Buffer.isBuffer(buffer) || buffer.length < 3) {
    return [];
  }

  const rootType = readByte();
  if (rootType !== TAG_COMPOUND) {
    throw new Error('Arquivo servers.dat não começa com TAG_Compound.');
  }
  readString(); // root name
  const root = readPayload(TAG_COMPOUND);
  return Array.isArray(root.servers) ? root.servers : [];
}

/**
 * Ensures the given server entry is present in <instanceDir>/servers.dat
 * without removing other servers the player may have saved.
 *
 * @param {string} instanceDir
 * @param {string} serverAddress
 * @param {string} [serverName='Craft das Férias']
 */
function ensureServerEntry(instanceDir, serverAddress, serverName = 'Craft das Férias') {
  const ip = typeof serverAddress === 'string' ? serverAddress.trim() : '';
  if (!ip) {
    return { updated: false, servers: [] };
  }

  fs.mkdirSync(instanceDir, { recursive: true });
  const filePath = path.join(instanceDir, 'servers.dat');

  let servers = [];
  if (fs.existsSync(filePath)) {
    try {
      servers = decodeServersDat(fs.readFileSync(filePath));
    } catch {
      servers = [];
    }
  }

  const existingIdx = servers.findIndex(
    (s) => s && (s.name === serverName || s.ip === ip)
  );

  if (existingIdx >= 0) {
    servers[existingIdx] = {
      ...servers[existingIdx],
      name: serverName,
      ip,
      acceptTextures: 1
    };
  } else {
    servers.unshift({
      name: serverName,
      ip,
      acceptTextures: 1,
      hidden: 0
    });
  }

  fs.writeFileSync(filePath, encodeServersDat(servers));
  return { updated: true, filePath, servers };
}

module.exports = {
  encodeServersDat,
  decodeServersDat,
  ensureServerEntry
};
