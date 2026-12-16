/**
 * Craft das Férias: recebe as respostas do questionário e grava na planilha.
 *
 * Cole este arquivo em Extensões → Apps Script da planilha e implante como
 * App da Web (passo a passo em site/README.md).
 *
 * Cada envio vira uma linha na aba "Respostas". A primeira resposta define as
 * colunas; uma pergunta nova depois vira coluna nova no fim, sem perder nada.
 * Quem responde de novo ganha outra linha: vale a mais recente.
 */

var SHEET_NAME = 'Respostas';

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000); // dois amigos enviando ao mesmo tempo não se atropelam
  try {
    var raw = e && e.postData ? e.postData.contents : '';
    var data = JSON.parse(raw);
    var record = flatten_(data, raw);

    var sheet = getSheet_();
    var header = ensureHeader_(sheet, Object.keys(record));
    var row = header.map(function (key) {
      return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : '';
    });
    sheet.appendRow(row);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService
    .createTextOutput('Craft das Férias: o recebedor de respostas está no ar.')
    .setMimeType(ContentService.MimeType.TEXT);
}

// Uma coluna por pergunta, mais data e hora, chute do navegador e o JSON bruto.
// Nome de coluna também vem do POST (aberto a qualquer um): passa por cell_.
function flatten_(data, raw) {
  var record = {};
  record['recebido_em'] = new Date();
  record['enviado_em'] = cell_(data.submittedAt);

  var answers = data.answers || {};
  Object.keys(answers).forEach(function (key) {
    record[cell_(key)] = cell_(answers[key]);
  });

  var detected = data.detected || {};
  Object.keys(detected).forEach(function (key) {
    record[cell_('detectado_' + key)] = cell_(detected[key]);
  });

  record['chute_nao_conferido'] = cell_(data.guessUntouched); // chute do navegador que a pessoa não mexeu
  record['versao'] = cell_(data.version);
  record['navegador'] = cell_(data.userAgent);
  record['json_bruto'] = String(raw).slice(0, 45000); // limite de uma célula: 50 mil caracteres
  return record;
}

// Texto livre que começa com = + - @ viraria fórmula; o apóstrofo impede.
function cell_(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) value = value.join(', ');
  if (typeof value === 'object') value = JSON.stringify(value);
  var s = String(value);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

// Cria o cabeçalho na primeira vez; chave nova vira coluna nova no fim.
function ensureHeader_(sheet, keys) {
  var lastCol = sheet.getLastColumn();
  var header = lastCol > 0 && sheet.getLastRow() > 0
    ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(cell_) // o Sheets devolve sem o apóstrofo
    : [];

  var missing = keys.filter(function (k) { return header.indexOf(k) === -1; });
  if (header.length === 0) {
    sheet.getRange(1, 1, 1, missing.length).setValues([missing]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, missing.length).setFontWeight('bold');
    return missing;
  }
  if (missing.length) {
    sheet.getRange(1, header.length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
    header = header.concat(missing);
  }
  return header;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
