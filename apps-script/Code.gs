/**
 * NZNK Web Studio: приймання заявок із сайту в Google Таблицю.
 *
 * Як підключити:
 * 1. Створіть Google Таблицю → Розширення → Apps Script.
 * 2. Вставте цей код у Code.gs та збережіть.
 * 3. Розгорнути → Нове розгортання → тип «Веб-застосунок».
 *    Виконувати від імені: «Я». Хто має доступ: «Усі».
 * 4. Скопіюйте URL веб-застосунку й вставте його в GOOGLE_SCRIPT_URL у index.html.
 * 5. Після будь-яких змін у коді: Розгорнути → Керувати розгортаннями → Редагувати → Нова версія.
 */

var HEADERS = [
  'Дата і час',
  "Ім'я",
  'Telegram / Телефон',
  'Сфера діяльності',
  'Мета сайту',
  'Обрані модулі',
  'Разом ($)',
  'Коментар'
];

// Формати колонок: усе текстом ('@'), крім суми.
// Текстовий формат не дає Таблиці сприймати «+380…» чи «=…» як формулу (помилка #ERROR!).
var FORMATS = ['@', '@', '@', '@', '@', '@', '0', '@'];

var DATE_FORMAT = 'dd.MM.yyyy HH:mm';

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
    var data = JSON.parse(raw);

    var name = clean_(data.name);
    var contact = clean_(data.contact);
    if (!name || !contact) {
      return json_({ ok: false, error: 'Ім’я та контакт обов’язкові' });
    }

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    ensureHeaders_(sheet);

    var row = [
      formatDate_(new Date()),
      name,
      contact,
      toText_(data.niche),
      toText_(data.goals),
      toText_(data.modules),
      Number(data.total) || 0,
      clean_(data.comment)
    ];

    var target = sheet.getRange(sheet.getLastRow() + 1, 1, 1, HEADERS.length);
    target.setNumberFormats([FORMATS]);   // спочатку формат «текст», потім значення
    target.setValues([row]);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// Перевірка в браузері: відкрийте URL веб-застосунку, має з'явитись «OK».
function doGet() {
  return ContentService.createTextOutput('OK');
}

/** Створює заголовки, якщо перший рядок порожній. */
function ensureHeaders_(sheet) {
  var first = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  var isEmpty = first.every(function (v) { return String(v).trim() === ''; });
  if (!isEmpty) return;

  var range = sheet.getRange(1, 1, 1, HEADERS.length);
  range.setNumberFormats([HEADERS.map(function () { return '@'; })]);
  range.setValues([HEADERS]);
  range.setFontWeight('bold');
  sheet.setFrozenRows(1);
}

/** Дата за київським часом. У старих середовищах зона може називатись Europe/Kiev. */
function formatDate_(d) {
  try {
    return Utilities.formatDate(d, 'Europe/Kyiv', DATE_FORMAT);
  } catch (e) {
    return Utilities.formatDate(d, 'Europe/Kiev', DATE_FORMAT);
  }
}

/** Масив або рядок → рядок через кому. */
function toText_(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) {
    return v.map(function (x) {
      return (x && typeof x === 'object') ? (x.name || '') : x;
    }).map(clean_).filter(Boolean).join(', ');
  }
  return clean_(v);
}

/** Рядок без зайвих пробілів і з обмеженою довжиною. */
function clean_(v) {
  if (v === null || v === undefined) return '';
  return String(v).trim().slice(0, 2000);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
