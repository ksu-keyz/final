// Шаблон для js/config.production.js.
// Реальний файл генерується GitHub Actions зі змінних репозиторію:
//   SUPABASE_URL                 (Actions Variables)
//   SUPABASE_PUBLISHABLE_KEY     (Actions Secrets)
// Цей файл не містить реальних ключів і призначений лише для довідки.
export const SUPABASE_URL = 'https://your-project.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_replace_me';

// НІКОЛИ не використовуйте service_role key у клієнтському коді.
// Publishable key можна віддавати браузеру: доступ контролюють RLS-політики Supabase.
