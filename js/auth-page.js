import { supabase } from './supabase.js';
import {
  validateEmail,
  validatePassword,
  validateFullName,
  validateConfirm,
} from './validation.js';
import { friendlyAuthError } from './messages.js';

const loginForm = document.querySelector('#login-form');
const registerForm = document.querySelector('#register-form');

function setFieldError(form, field, message) {
  const target = form.querySelector(`[data-error-for="${field}"]`);
  const input = form.elements[field];
  if (target) target.textContent = message || '';
  if (input) {
    input.classList.toggle('input-invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }
}

function clearErrors(form) {
  const formError = form.querySelector('[data-form-error]');
  if (formError) formError.textContent = '';
  form.querySelectorAll('[data-error-for]').forEach((node) => {
    node.textContent = '';
  });
  form.querySelectorAll('.input-invalid').forEach((node) => {
    node.classList.remove('input-invalid');
    node.setAttribute('aria-invalid', 'false');
  });
}

function showFormError(form, message) {
  const target = form.querySelector('[data-form-error]');
  if (target) target.textContent = message;
}

function setBusy(form, busy) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  form.setAttribute('aria-busy', busy ? 'true' : 'false');
  button.setAttribute('aria-busy', busy ? 'true' : 'false');
  button.disabled = busy;
  if (busy) {
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
    button.textContent = button.dataset.busyText || 'Зачекайте…';
  } else {
    button.textContent = button.dataset.originalText || button.textContent;
  }
}

// Показати / приховати пароль
document.querySelectorAll('[data-toggle-password]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.togglePassword);
    if (!input) return;
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    button.textContent = visible ? '🙈' : '👁';
    button.setAttribute('aria-label', visible ? 'Приховати пароль' : 'Показати пароль');
  });
});

// Якщо вже увійшли — не тримаємо користувача на формі входу
(async () => {
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) window.location.replace('../index.html');
  } catch (error) {
    console.error('[session check]', error);
  }
})();

if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors(loginForm);

    const email = loginForm.elements.email.value.trim();
    const password = loginForm.elements.password.value;
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);

    if (emailError || passwordError) {
      setFieldError(loginForm, 'email', emailError);
      setFieldError(loginForm, 'password', passwordError);
      return;
    }

    setBusy(loginForm, true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(loginForm, false);

    if (error) {
      showFormError(loginForm, friendlyAuthError(error));
      return;
    }

    window.location.replace('../index.html');
  });
}

if (registerForm) {
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearErrors(registerForm);

    const fullName = registerForm.elements.full_name.value.trim();
    const email = registerForm.elements.email.value.trim();
    const password = registerForm.elements.password.value;
    const confirm = registerForm.elements.confirm_password.value;

    const errors = {
      full_name: validateFullName(fullName),
      email: validateEmail(email),
      password: validatePassword(password, { checkStrength: true }),
      confirm_password: validateConfirm(password, confirm),
    };

    if (Object.values(errors).some(Boolean)) {
      Object.entries(errors).forEach(([field, message]) => {
        setFieldError(registerForm, field, message);
      });
      return;
    }

    setBusy(registerForm, true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    setBusy(registerForm, false);

    if (error) {
      showFormError(registerForm, friendlyAuthError(error));
      return;
    }

    if (data.session) {
      window.location.replace('../index.html');
      return;
    }

    // Email confirmation is enabled — there is no session yet.
    registerForm.hidden = true;
    const success = document.querySelector('[data-signup-success]');
    if (success) {
      success.hidden = false;
      const emailNode = success.querySelector('[data-signup-email]');
      if (emailNode) emailNode.textContent = email;
    }
  });
}
