# Party Rent — клієнтський застосунок

Базовий стек: **звичайний HTML + CSS + ES-модулі JavaScript** і `@supabase/supabase-js` з CDN.
Збірка не потрібна, але відкривати файли напряму через `file://` не можна — module-імпорти
і Supabase Auth працюють тільки через локальний HTTP-сервер.

## Запуск

**Рекомендовано:** відкрийте папку `D:\final` у Visual Studio Code, встановіть розширення
**Live Server** (Ritwick Dey) і натисніть **Go Live** — зазвичай він відкриє
`http://localhost:5500`. Потім перейдіть на `pages/login.html` або одразу на `index.html`.

Альтернативи з термінала:

```bash
# у цій папці (D:\final)
python -m http.server 5173
# або, якщо встановлено Node:
npx serve .
```

Не відкривайте файли через `file://` — ES-модулі та Supabase Auth потребують HTTP.

## Конфігурація

Конфігурація Supabase не зберігається в коді як секрет. `js/config.js` шукає значення
в такому порядку:

1. `window.__SUPABASE_CONFIG__` — runtime-ін’єкція (наприклад, через `env.js`, якщо потрібно).
2. `js/config.local.js` — локальний оверрайд для розробки, у `.gitignore`.
3. `js/config.production.js` — генерується GitHub Actions зі змінних репозиторію, теж у `.gitignore`.

`js/supabase.js` створює клієнт із persistSession / autoRefreshToken.

Publishable key не є секретом, але ми все одно виносимо його в конфігурацію/змінні.
Доступ контролюють RLS-політики Supabase. **Service role key у клієнті ніколи не використовуємо.**

## GitHub Pages

Сайт є статичним, тому Python, Node чи серверний код після публікації не потрібні.
GitHub Pages віддає звичайні `.html`/`.css`/`.js` файли по HTTPS — цього достатньо для
ES-модулів і Supabase Auth.

Перед публікацією:

1. У GitHub: **Settings → Secrets and variables → Actions** додайте:
   - Variables → `SUPABASE_URL` = `https://your-project.supabase.co`
   - Secrets → `SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_...`
2. Не комітьте `js/config.local.js` і `js/config.production.js` — вони в `.gitignore`.
3. У GitHub: **Settings → Pages → Build and deployment → Source** = **GitHub Actions**.
4. При пуші в `main` workflow `.github/workflows/deploy.yml` згенерує
   `js/config.production.js` зі змінних і задеплоїть сайт.
5. У Supabase: **Authentication → URL Configuration** додайте в **Redirect URLs**:
   - `https://<username>.github.io/<repo>/`
   - `https://<username>.github.io/<repo>/index.html`
   - `https://<username>.github.io/<repo>/pages/login.html`
   - `https://<username>.github.io/<repo>/pages/register.html`
6. Там само вкажіть **Site URL** = `https://<username>.github.io/<repo>/`.

Шаблон змінних є у `.env.example`. Відносні шляхи в проєкті (`./pages/login.html`,
`../index.html`) працюють і для користувацьких сторінок вигляду
`https://<username>.github.io/<repo>/`.

## Структура

```
index.html              головна сторінка: сесія, профіль, каталог, заявки, адмін-користувачі
pages/login.html        вхід: email + пароль + посилання на реєстрацію
pages/register.html     реєстрація: ім’я + email + пароль + підтвердження
css/styles.css          спільні стилі
js/config.production.example.js шаблон конфігурації без реальних ключів (комітиться)
js/config.local.js      локальний оверрайд (не в git)
js/config.js            вибір конфігурації: runtime → local → CI
.github/workflows/deploy.yml  генерація конфігурації зі змінних і деплой на Pages
js/supabase.js          Supabase client
js/validation.js        валідація полів
js/messages.js          зрозумілі повідомлення про помилки
js/auth-page.js         логіка сторінок входу/реєстрації
js/app.js               перевірка сесії, профіль, logout, підключення CRUD
js/data.js              запити до Supabase (CRUD)
js/crud.js              рольовий UI, таблиці, форми, фільтри, підтвердження видалень
```

## Демо-акаунт

```
test@mail.com / Test1234!   (роль admin)
```

Нові користувачі через форму реєстрації отримують роль `user` — її призначає тригер
у базі даних, клієнт не може підмінити роль через `raw_user_meta_data`.

## Що реалізовано

### 3.1 · Автентифікація

- Вхід і реєстрація з валідацією та дружніми помилками.
- Вихід із cleared станом і перенаправленням на сторінку входу.
- Читання ролі з `profiles` після входу.
- Приховування адмін-елементів для `user` (реальний захист — RLS у БД).
- Екран блокування для `is_blocked = true`.
- Короткі налаштування профілю: ім’я; ролі й блокування керуються окремо в адмін-розділі.

### 3.2 · CRUD за ролями

**Користувач (`user`)**

- Read: каталог із пошуком за назвою, фільтрами за категорією та доступністю; власні заявки.
- Create: нова заявка на обладнання з перевіркою кількості та дат.
- Update: редагування кількості/дат/обладнання, поки заявка `pending`.
- Delete: скасування власної `pending`-заявки (двоетапне підтвердження).

**Адміністратор (`admin`)**

- Read: повний каталог, всі заявки з ім’ям користувача, список профілів.
- Create: нове обладнання через форму з валідацією `available ≤ total`.
- Update: характеристики/стан обладнання, статус будь-якої заявки, роль і блокування інших користувачів.
- Delete: обладнання та будь-які заявки. Видалення обладнання зі заявками блокується
  зрозумілим повідомленням (FK `ON DELETE RESTRICT`).

Після кожної мутації таблиці перезавантажуються з Supabase. Порожні стани, помилки
і стан завантаження показані окремо. Адмін не може редагувати власну роль/блокування
у таблиці користувачів — відповідні органи керування для нього неактивні.

### 3.3 · Якість коду та UX

- Конфігурація Supabase винесена в змінні/конфігураційні файли; у коді немає service_role key.
- Для всіх таблиць є окремі стани: завантаження, порожній список і помилка запиту.
- Помилки валідації, мережі та БД мають зрозумілі українські повідомлення;
  під час операцій кнопки позначаються `aria-busy` і блокуються.
- Після створення/редагування/видалення дані перезавантажуються з Supabase,
  включно з пов’язаними таблицями: назва обладнання в заявках та ім’я користувача
  після зміни профілю.

## База даних

Додатково до RLS-політик, `bookings_equipment_id_fkey` змінено на `ON DELETE RESTRICT`,
щоб видалення обладнання не видаляло заявки мовчки.
