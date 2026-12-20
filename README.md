# NZNK Web Studio: лендінг

Статичний сайт в одному файлі `index.html` (HTML, CSS і JS всередині). Збирати нічого не потрібно.

## Запуск
- Локально: відкрийте `index.html` у браузері.
- Хостинг: завантажте файли на Vercel, Netlify, Cloudflare Pages, GitHub Pages або звичайний хостинг. `index.html` має бути в корені.

## Заявки (Google Apps Script)
Код лежить у `apps-script/Code.gs`. Він записує заявку в таблицю (є колонка «Джерело (UTM)») і надсилає лист на `NOTIFICATION_EMAIL`.
Після оновлення коду: запустіть `testNotification`, дайте дозволи, потім Розгорнути → Керувати розгортаннями → Редагувати → Нова версія.
URL веб-застосунку вставлений у `GOOGLE_SCRIPT_URL` в `index.html`.

## Аналітика
- GA4: `G-FYRGQTN03R`, Microsoft Clarity: `zvz8qwp5fn`. Обидва запускаються одразу при завантаженні (інформування + opt-out). Якщо відвідувач натиснув «Вимкнути» в cookie-банері, відмова зберігається в localStorage, трекінг не вантажиться й аналітичні cookie видаляються.
- Події GA4: `cta_click`, `add_to_cart` / `remove_from_cart` (модулі калькулятора), `generate_lead` (з `value` = сума).
- UTM: `utm_source`, `utm_medium`, `utm_campaign` зберігаються в sessionStorage й потрапляють у заявку в полі `source`.
  Приклад посилання: `https://ваш-сайт/?utm_source=kava&utm_medium=qr&utm_campaign=sticker`

## Перед публікацією
1. Замініть зразкові відгуки в масиві `REVIEWS` на реальні.
2. Покажіть юристу Політику конфіденційності, Cookie та Умови використання.

## Зовнішні ресурси
Google Fonts, Cloudinary (відео й зображення), Google Analytics, Microsoft Clarity.
