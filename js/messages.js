export function friendlyAuthError(error) {
  if (!error) return 'Сталася невідома помилка. Спробуйте ще раз.';
  const message = String(error.message || error.error_description || error);
  const lower = message.toLowerCase();

  if (/failed to fetch|network|fetch|timeout|econnrefused/i.test(message)) {
    return 'Не вдалося з’єднатися з сервером. Перевірте інтернет і спробуйте ще раз.';
  }
  if (/invalid login credentials|invalid email or password/i.test(lower)) {
    return 'Неправильна пошта або пароль. Перевірте дані й спробуйте ще раз.';
  }
  if (/email not confirmed/i.test(lower)) {
    return 'Пошта ще не підтверджена. Відкрийте лист від Supabase і підтвердьте її.';
  }
  if (/user already registered|already exists|duplicate/i.test(lower)) {
    return 'Користувач із такою поштою вже існує. Увійдіть або відновіть пароль.';
  }
  if (/password should be at least|weak password/i.test(lower)) {
    return 'Пароль надто простий. Використовуйте щонайменше 8 символів, літеру й цифру.';
  }
  if (/unable to validate email|invalid format|invalid email/i.test(lower)) {
    return 'Некоректна адреса пошти. Приклад: name@example.com.';
  }
  if (/rate limit|too many requests/i.test(lower)) {
    return 'Забагато спроб. Зачекайте хвилину і спробуйте знову.';
  }
  if (/signup is disabled/i.test(lower)) {
    return 'Реєстрація тимчасово закрита. Зверніться до адміністратора.';
  }
  if (/database error querying schema|internal server error|status 500/i.test(lower)) {
    return 'Сервіс автентифікації тимчасово недоступний. Спробуйте пізніше.';
  }

  console.error('[auth]', error);
  return 'Не вдалося виконати дію. Спробуйте ще раз або зверніться до адміністратора.';
}

export function friendlyDataError(error) {
  if (!error) return null;
  const message = String(error.message || error);
  if (/failed to fetch|network|fetch/i.test(message)) {
    return 'Немає зв’язку з базою даних. Перевірте інтернет і оновіть сторінку.';
  }
  if (/row-level security|permission denied/i.test(message)) {
    return 'Недостатньо прав для цієї дії.';
  }
  if (/foreign key constraint|cannot delete or update a parent row/i.test(message)) {
    return 'Не можна видалити запис: є пов’язані дані. Спочатку видаліть або змініть залежні записи.';
  }
  if (/check constraint/i.test(message)) {
    return 'Некоректні значення форми. Перевірте кількість і дати.';
  }
  if (/duplicate key|unique constraint/i.test(message)) {
    return 'Такий запис уже існує.';
  }
  console.error('[data]', error);
  return `Не вдалося зберегти дані: ${message}`;
}
