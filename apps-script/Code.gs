/**
 * NZNK Web Studio: приймання заявок із сайту.
 * Записує заявку в Google Таблицю й надсилає структурований лист на пошту.
 *
 * Як підключити:
 * 1. Створіть Google Таблицю → Розширення → Apps Script.
 * 2. Вставте цей код у Code.gs та збережіть.
 * 3. Один раз запустіть функцію testNotification (кнопка «Виконати») і дайте дозвіл
 *    на роботу з таблицею та надсилання пошти. Вам прийде тестовий лист.
 * 4. Розгорнути → Нове розгортання → тип «Веб-застосунок».
 *    Виконувати від імені: «Я». Хто має доступ: «Усі».
 * 5. Скопіюйте URL веб-застосунку й вставте його в GOOGLE_SCRIPT_URL у index.html.
 * 6. Після будь-яких змін у коді: Розгорнути → Керувати розгортаннями → Редагувати → Нова версія.
 */

// Пошта, на яку приходять сповіщення про нові заявки
var NOTIFICATION_EMAIL = "fopnyzhnyka@gmail.com";

var HEADERS = [
  'Дата і час',
  "Ім'я",
  'Telegram / Телефон',
  'Сфера діяльності',
  'Мета сайту',
  'Обрані модулі',
  'Разом ($)',
  'Коментар',
  'Джерело (UTM)'
];

// Формати колонок: усе текстом ('@'), крім суми.
// Текстовий формат не дає Таблиці сприймати «+380…» чи «=…» як формулу (помилка #ERROR!).
var FORMATS = ['@', '@', '@', '@', '@', '@', '0', '@', '@'];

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

    var rec = {
      date: formatDate_(new Date()),
      name: name,
      contact: contact,
      niche: toText_(data.niche),
      goals: toText_(data.goals),
      modules: toText_(data.modules),
      total: Number(data.total) || 0,
      comment: clean_(data.comment),
      source: clean_(data.source) || 'Прямий захід'   // UTM: source / medium / campaign
    };

    var row = [rec.date, rec.name, rec.contact, rec.niche, rec.goals, rec.modules, rec.total, rec.comment, rec.source];
    var target = sheet.getRange(sheet.getLastRow() + 1, 1, 1, HEADERS.length);
    target.setNumberFormats([FORMATS]);   // спочатку формат «текст», потім значення
    target.setValues([row]);
    SpreadsheetApp.flush();               // гарантуємо, що рядок збережено до відправки листа

    // Лист окремо: будь-який збій пошти не повинен зіпсувати збережену заявку
    try {
      sendNotification_(rec, sheet);
    } catch (mailErr) {
      console.error('Не вдалося надіслати лист: ' + mailErr);
    }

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

/**
 * Запустіть вручну один раз: дасть потрібні дозволи й надішле тестовий лист.
 * Рядок у таблицю при цьому не додається.
 */
function testNotification() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  sendNotification_({
    date: formatDate_(new Date()),
    name: 'Тестова заявка',
    contact: '@nznk_test',
    niche: 'Барбершоп',
    goals: 'Більше записів, Бронювання онлайн',
    modules: 'Базовий сайт-візитка, Відео на першому екрані, Форма запису з сповіщенням на Email',
    total: 450,
    comment: 'Це тестовий лист для перевірки сповіщень.',
    source: 'kava / qr / sticker'
  }, sheet);
}

// ───────────────────────── Лист ─────────────────────────

function sendNotification_(rec, sheet) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetUrl = ss.getUrl() + '#gid=' + sheet.getSheetId();

  // Прибираємо переноси рядків із імені, щоб не зламати заголовок листа
  var safeName = rec.name.replace(/[\r\n]+/g, ' ');
  var subject = `Нова заявка з сайту NZNK: ${safeName} — $${rec.total}`;

  var modulesList = rec.modules ? rec.modules.split(', ') : [];

  // Текстова версія (для клієнтів без HTML)
  var lines = [
    'Нова заявка з сайту NZNK Web Studio',
    '',
    'Дата і час: ' + rec.date,
    "Ім'я: " + rec.name,
    'Telegram / Телефон: ' + rec.contact,
    'Сфера діяльності: ' + (rec.niche || '—'),
    'Мета сайту: ' + (rec.goals || '—'),
    'Обрані модулі:'
  ];
  if (modulesList.length) {
    modulesList.forEach(function (m) { lines.push('  • ' + m); });
  } else {
    lines.push('  —');
  }
  lines.push('Разом: $' + rec.total);
  lines.push('Коментар: ' + (rec.comment || '—'));
  lines.push('Джерело (UTM): ' + (rec.source || '—'));
  lines.push('');
  lines.push('Відкрити таблицю: ' + sheetUrl);

  MailApp.sendEmail({
    to: NOTIFICATION_EMAIL,
    subject: subject,
    body: lines.join('\n'),
    htmlBody: buildHtml_(rec, modulesList, sheetUrl),
    name: 'NZNK Web Studio'
  });
}

function buildHtml_(rec, modulesList, sheetUrl) {
  var FONT = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

  function field(label, valueHtml) {
    return '<tr><td style="padding:0 24px 16px;' + FONT + '">' +
      '<div style="font-size:12px;line-height:16px;color:#8a867e;letter-spacing:.04em;text-transform:uppercase;">' + label + '</div>' +
      '<div style="font-size:16px;line-height:24px;color:#121212;margin-top:2px;word-break:break-word;">' + valueHtml + '</div>' +
      '</td></tr>';
  }

  var contactHtml = contactLink_(rec.contact);
  var modulesHtml = modulesList.length
    ? '<ul style="margin:4px 0 0;padding-left:18px;">' +
      modulesList.map(function (m) { return '<li style="margin:2px 0;">' + esc_(m) + '</li>'; }).join('') +
      '</ul>'
    : '—';

  var preheader = esc_(rec.contact + (rec.niche ? ' · ' + rec.niche : ''));

  return '' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">' + preheader + '</div>' +
    '<div style="background:#ebe8e2;padding:16px 8px;' + FONT + '">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ' +
      'style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;">' +

    // шапка
    '<tr><td style="background:#111111;padding:20px 24px;' + FONT + '">' +
      '<div style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-.01em;">NZNK <span style="font-weight:400;">Web Studio</span></div>' +
      '<div style="color:#a8a49c;font-size:13px;margin-top:2px;">Нова заявка з сайту</div>' +
    '</td></tr>' +

    // ім'я та бюджет
    '<tr><td style="padding:24px 24px 20px;' + FONT + '">' +
      '<div style="font-size:24px;line-height:30px;font-weight:600;color:#121212;letter-spacing:-.02em;word-break:break-word;">' + esc_(rec.name) + '</div>' +
      '<div style="margin-top:12px;display:inline-block;background:#111111;color:#ffffff;border-radius:8px;padding:8px 14px;font-size:20px;font-weight:600;">$' + esc_(String(rec.total)) + '</div>' +
    '</td></tr>' +

    field('Telegram / Телефон', contactHtml) +
    field('Сфера діяльності', esc_(rec.niche) || '—') +
    field('Мета сайту', esc_(rec.goals) || '—') +
    field('Обрані модулі', modulesHtml) +
    field('Коментар', rec.comment ? esc_(rec.comment).replace(/\r?\n/g, '<br>') : '—') +
    field('Джерело (UTM)', esc_(rec.source) || '—') +
    field('Дата і час', esc_(rec.date)) +

    // кнопка
    '<tr><td style="padding:8px 24px 28px;' + FONT + '">' +
      '<a href="' + esc_(sheetUrl) + '" style="display:inline-block;background:#111111;color:#ffffff;text-decoration:none;' +
        'font-size:15px;font-weight:600;padding:14px 22px;border-radius:8px;">Відкрити таблицю</a>' +
    '</td></tr>' +

    '</table>' +
    '</td></tr></table></div>';
}

/** Telegram-нік → посилання на t.me, телефон → tel:, інакше простий текст. */
function contactLink_(contact) {
  var c = String(contact).trim();
  var linkStyle = 'color:#121212;text-decoration:underline;';
  if (/^@?[A-Za-z][A-Za-z0-9_]{3,31}$/.test(c)) {
    var nick = c.replace(/^@/, '');
    return '<a href="https://t.me/' + esc_(nick) + '" style="' + linkStyle + '">' + esc_(c) + '</a>';
  }
  if (/^\+?[\d\s()\-]{7,}$/.test(c)) {
    var digits = c.replace(/[^\d+]/g, '');
    return '<a href="tel:' + esc_(digits) + '" style="' + linkStyle + '">' + esc_(c) + '</a>';
  }
  return esc_(c);
}

/** Екранування для HTML: значення з форми не можуть вставити розмітку в лист. */
function esc_(v) {
  return String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ───────────────────────── Таблиця ─────────────────────────

/** Створює заголовки, якщо перший рядок порожній. */
function ensureHeaders_(sheet) {
  var first = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  var isEmpty = first.every(function (v) { return String(v).trim() === ''; });
  if (!isEmpty) {
    // Доповнюємо заголовки, яких бракує (наприклад, нова колонка «Джерело (UTM)» у вже наявній таблиці)
    for (var i = 0; i < HEADERS.length; i++) {
      if (String(first[i]).trim() === '') {
        var cell = sheet.getRange(1, i + 1);
        cell.setNumberFormat('@');
        cell.setValue(HEADERS[i]);
        cell.setFontWeight('bold');
      }
    }
    return;
  }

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
