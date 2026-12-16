'use strict';

const crypto = require('crypto');

const NICK_REGEX = /^[A-Za-z0-9_]{3,16}$/;

/**
 * Validates a Minecraft player nickname (3-16 chars, ASCII letters, digits, underscore).
 *
 * @param {string} nick
 * @returns {{ valid: boolean, nick?: string, error?: string }}
 */
function validateNick(nick) {
  if (typeof nick !== 'string') {
    return {
      valid: false,
      error: 'Digite um nick válido (3 a 16 caracteres: letras, números ou _).'
    };
  }

  if (nick.length < 3 || nick.length > 16) {
    return {
      valid: false,
      error: 'O nick precisa ter entre 3 e 16 caracteres.'
    };
  }

  if (!NICK_REGEX.test(nick)) {
    return {
      valid: false,
      error: 'Use apenas letras, números e underline (_) sem espaços.'
    };
  }

  return { valid: true, nick };
}

/**
 * Computes the standard Minecraft offline UUID (RFC 4122 version 3 MD5 of "OfflinePlayer:<nick>").
 * Matches Forge/Vanilla servers running with online-mode=false.
 *
 * @param {string} nick
 * @returns {string}
 */
function offlineUuid(nick) {
  const check = validateNick(nick);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const hash = crypto.createHash('md5').update(`OfflinePlayer:${nick}`, 'utf8').digest();
  // Set version to 3 (0011xxxx)
  hash[6] = (hash[6] & 0x0f) | 0x30;
  // Set variant to RFC 4122 (10xxxxxx)
  hash[8] = (hash[8] & 0x3f) | 0x80;

  const hex = hash.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32)
  ].join('-');
}

/**
 * Builds an MCLC-compatible offline authorization object.
 *
 * @param {string} nick
 */
function createOfflineAuth(nick) {
  const check = validateNick(nick);
  if (!check.valid) {
    throw new Error(check.error);
  }

  const uuid = offlineUuid(nick);
  const compact = uuid.replace(/-/g, '');

  return {
    access_token: compact,
    client_token: compact,
    uuid,
    name: nick,
    user_properties: '{}',
    meta: {
      type: 'offline',
      demo: false
    }
  };
}

/**
 * Resolves Microsoft OAuth login mode.
 * Always available via msmc default OAuth flow; uses custom azureClientId when provided by manifest.
 *
 * @param {object|null|undefined} manifest
 * @returns {{ available: boolean, mode: 'custom'|'default', clientId: string }}
 */
function checkMicrosoftAvailability(manifest) {
  const clientId =
    manifest && typeof manifest.azureClientId === 'string'
      ? manifest.azureClientId.trim()
      : '';

  return {
    available: true,
    mode: clientId ? 'custom' : 'default',
    clientId
  };
}

/**
 * Redacts Minecraft / OAuth tokens from log lines before writing to disk or IPC.
 *
 * @param {string} line
 * @returns {string}
 */
function redactSensitiveText(line) {
  return String(line ?? '')
    .replace(/(--accessToken|--clientToken)\s+\S+/gi, '$1 [REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]')
    .replace(/(refresh_token["']?\s*[:=]\s*["']?)[^\s&"']+/gi, '$1[REDACTED]')
    .replace(/("(?:access_token|client_token|refresh)"\s*:\s*")[^"]+(")/gi, '$1[REDACTED]$2');
}

module.exports = {
  NICK_REGEX,
  validateNick,
  offlineUuid,
  createOfflineAuth,
  checkMicrosoftAvailability,
  redactSensitiveText
};
