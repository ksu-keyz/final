const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s'\-]{1,99}$/u;

export function validateEmail(value) {
  const email = (value || '').trim();
  if (!email) return 'Введіть електронну пошту.';
  if (email.length > 254) return 'Адреса пошти занадто довга.';
  if (!EMAIL_RE.test(email)) return 'Введіть коректну пошту, наприклад name@example.com.';
  return null;
}

export function validatePassword(value, { checkStrength = false } = {}) {
  const password = value || '';
  if (!password) return 'Введіть пароль.';
  if (checkStrength) {
    if (password.length < 8) return 'Пароль має бути не коротшим за 8 символів.';
    if (!/[\p{L}]/u.test(password)) return 'Додайте хоча б одну літеру.';
    if (!/\d/.test(password)) return 'Додайте хоча б одну цифру.';
  }
  return null;
}

export function validateFullName(value) {
  const name = (value || '').trim();
  if (!name) return "Введіть ім'я та прізвище.";
  if (!NAME_RE.test(name)) {
    return "Ім'я має містити лише літери, пробіли, дефіс або апостроф (2–100 символів).";
  }
  return null;
}

export function validateConfirm(password, confirm) {
  if (!confirm) return 'Повторіть пароль.';
  if (password !== confirm) return 'Паролі не збігаються.';
  return null;
}

export function validateShortText(value, label, max = 120) {
  const text = (value || '').trim();
  if (!text) return `Введіть ${label}.`;
  if (text.length > max) return `Значення «${label}» занадто довге (максимум ${max} символів).`;
  return null;
}

export function validateInt(value, label, { min = 0, max = Infinity } = {}) {
  const raw = String(value ?? '').trim();
  if (!raw) return `Введіть ${label}.`;
  const number = Number(raw);
  if (!Number.isInteger(number)) return `Значення «${label}» має бути цілим числом.`;
  if (number < min) return `Значення «${label}» не може бути менше ${min}.`;
  if (number > max) return `Значення «${label}» не може перевищувати ${max}.`;
  return null;
}

export function validateDate(value, label) {
  const raw = String(value || '');
  if (!raw) return `Виберіть ${label}.`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `Некоректна дата. Перевірте ${label}.`;
  return null;
}

export function validateDateRange(from, to) {
  if (to < from) return 'Дата завершення має бути не ранішою за дату початку.';
  return null;
}
