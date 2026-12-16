// Розв’язання конфігурації Supabase без секретів у коді.
// Порядок пріоритету:
//   1. window.__SUPABASE_CONFIG__ (якщо ін’єктивний env.js)
//   2. js/config.local.js        (локальний оверрайд, у .gitignore)
//   3. js/config.production.js   (генерується CI зі змінних репозиторію, у .gitignore)
const hasPair = (config) => Boolean(config?.SUPABASE_URL && config?.SUPABASE_KEY);

const runtime = window.__SUPABASE_CONFIG__ || {};
const hostname = window.location.hostname;
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(hostname);

let local = null;
if (isLocal && !hasPair(runtime)) {
  try {
    local = await import('./config.local.js');
  } catch {
    // Локальний оверрайд необов’язковий.
  }
}

let production = null;
if (!hasPair(runtime) && !hasPair(local)) {
  try {
    production = await import('./config.production.js');
  } catch {
    // У локальній розробці достатньо config.local.js; у CI файл генерується автоматично.
  }
}

export const SUPABASE_URL = runtime.SUPABASE_URL || local?.SUPABASE_URL || production?.SUPABASE_URL;
export const SUPABASE_KEY = runtime.SUPABASE_KEY || local?.SUPABASE_KEY || production?.SUPABASE_KEY;

if (!hasPair({ SUPABASE_URL, SUPABASE_KEY })) {
  throw new Error(
    'Не задано конфігурацію Supabase. Створіть js/config.local.js для локальної роботи ' +
      'або задайте SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY у налаштуваннях GitHub Actions.'
  );
}
