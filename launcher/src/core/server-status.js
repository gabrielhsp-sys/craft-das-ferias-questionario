'use strict';

const net = require('net');

function writeVarInt(value) {
  let v = value >>> 0;
  const bytes = [];
  while ((v & ~0x7f) !== 0) {
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  bytes.push(v);
  return Buffer.from(bytes);
}

function readVarInt(buffer, offset = 0) {
  let num = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buffer.length) {
    const b = buffer[pos++];
    num |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) {
      return { value: num, nextOffset: pos };
    }
    shift += 7;
    if (shift > 35) {
      throw new Error('VarInt excedeu o limite.');
    }
  }
  return null;
}

/**
 * Parses `<host>[:port]` or `[ipv6]:port` into `{ host, port }`, defaulting to port 25565.
 */
function parseServerAddress(address) {
  const raw = String(address || '').trim();
  if (!raw) return null;

  let host = raw;
  let port = 25565;

  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    if (end <= 1) return null;
    host = raw.slice(1, end).trim();
    const rest = raw.slice(end + 1);
    if (rest.startsWith(':')) {
      const p = Number(rest.slice(1));
      if (!Number.isInteger(p) || p <= 0 || p > 65535) return null;
      port = p;
    } else if (rest.length > 0) {
      return null;
    }
  } else {
    const idx = raw.lastIndexOf(':');
    if (idx > 0 && raw.indexOf(':') === idx) {
      const p = Number(raw.slice(idx + 1));
      if (!Number.isInteger(p) || p <= 0 || p > 65535) return null;
      port = p;
      host = raw.slice(0, idx).trim();
    }
  }

  if (!host || /\s/.test(host)) return null;
  return { host, port };
}

/**
 * Builds a valid Minecraft Server List Ping (SLP) handshake + status request payload.
 */
function buildSlpHandshakePacket(host, port, protocolVersion = 763) {
  const hostBuf = Buffer.from(host, 'utf8');
  const portBuf = Buffer.alloc(2);
  portBuf.writeUInt16BE(port, 0);

  const handshakeBody = Buffer.concat([
    writeVarInt(0x00),
    writeVarInt(protocolVersion),
    writeVarInt(hostBuf.length),
    hostBuf,
    portBuf,
    writeVarInt(1)
  ]);

  const handshakePacket = Buffer.concat([writeVarInt(handshakeBody.length), handshakeBody]);
  const statusRequest = Buffer.from([0x01, 0x00]);
  return Buffer.concat([handshakePacket, statusRequest]);
}

/**
 * Queries a Minecraft Java server via SLP over TCP to retrieve live online/max player counts.
 * Never rejects; resolves `{ online: false, error }` on network/timeout failure.
 */
function queryServerStatus(serverAddress, { timeoutMs = 4000, protocolVersion = 763 } = {}) {
  const parsed = parseServerAddress(serverAddress);
  if (!parsed) {
    return Promise.resolve({ online: false, error: 'Endereço inválido.' });
  }

  return new Promise((resolve) => {
    const startedAt = Date.now();
    const sock = net.connect({ host: parsed.host, port: parsed.port });
    let settled = false;
    let acc = Buffer.alloc(0);

    const finish = (result) => {
      if (settled) return;
      settled = true;
      sock.removeAllListeners();
      sock.destroy();
      resolve(result);
    };

    sock.setTimeout(timeoutMs, () => {
      finish({ online: false, error: 'Tempo esgotado ao consultar servidor.' });
    });

    sock.on('error', (err) => {
      finish({ online: false, error: err && err.message ? err.message : 'Servidor inacessível.' });
    });

    sock.on('close', () => {
      finish({ online: false, error: 'Conexão encerrada antes da resposta.' });
    });

    sock.on('connect', () => {
      sock.write(buildSlpHandshakePacket(parsed.host, parsed.port, protocolVersion));
    });

    sock.on('data', (chunk) => {
      acc = Buffer.concat([acc, chunk]);
      try {
        const pktLen = readVarInt(acc, 0);
        if (!pktLen) return;
        const totalNeeded = pktLen.nextOffset + pktLen.value;
        if (acc.length < totalNeeded) return;

        const pktId = readVarInt(acc, pktLen.nextOffset);
        if (!pktId || pktId.value !== 0x00) {
          finish({ online: false, error: 'Resposta SLP inesperada.' });
          return;
        }
        const jsonLen = readVarInt(acc, pktId.nextOffset);
        if (!jsonLen || acc.length < jsonLen.nextOffset + jsonLen.value) {
          finish({ online: false, error: 'Payload JSON SLP incompleto.' });
          return;
        }

        const rawJson = acc
          .subarray(jsonLen.nextOffset, jsonLen.nextOffset + jsonLen.value)
          .toString('utf8');
        const payload = JSON.parse(rawJson);
        const players = payload && payload.players ? payload.players : {};
        const sample = Array.isArray(players.sample)
          ? players.sample.map((p) => p && p.name).filter(Boolean)
          : [];

        finish({
          online: true,
          playersOnline: Number.isFinite(Number(players.online)) ? Number(players.online) : 0,
          playersMax: Number.isFinite(Number(players.max)) ? Number(players.max) : 0,
          playerNames: sample,
          pingMs: Date.now() - startedAt
        });
      } catch (err) {
        finish({ online: false, error: err.message });
      }
    });
  });
}

module.exports = {
  writeVarInt,
  readVarInt,
  parseServerAddress,
  buildSlpHandshakePacket,
  queryServerStatus
};
