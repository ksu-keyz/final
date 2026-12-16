import { supabase } from './supabase.js';
import { validateFullName } from './validation.js';
import { friendlyDataError } from './messages.js';
import { setupCrud, applyRole, refreshProfiles } from './crud.js';

const el = (id) => document.getElementById(id);
const state = { user: null, profile: null };

function setFatal(message) {
  const loading = el('app-loading');
  loading.hidden = false;
  loading.classList.add('state-error');
  loading.textContent = message;
}

function setProfileMessage(kind, message) {
  const errorNode = document.querySelector('[data-profile-error]');
  const successNode = document.querySelector('[data-profile-success]');
  if (errorNode) errorNode.textContent = kind === 'error' ? message : '';
  if (successNode) successNode.textContent = kind === 'success' ? message : '';
}

function setBusy(button, busy, busyText = 'Зберігаємо…') {
  if (!button) return;
  if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
  button.disabled = busy;
  button.setAttribute('aria-busy', busy ? 'true' : 'false');
  button.textContent = busy ? busyText : button.dataset.originalText;
}

function render() {
  const profile = state.profile;
  if (!profile) return;

  el('user-email').textContent = state.user?.email || '—';
  const badge = el('role-badge');
  const isAdmin = profile.role === 'admin';
  badge.textContent = isAdmin ? 'Адміністратор' : 'Користувач';
  badge.classList.toggle('badge-admin', isAdmin);

  el('profile-name').value = profile.full_name || '';
  applyRole(profile);
}

async function loadProfile() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_blocked')
    .eq('id', state.user.id)
    .maybeSingle();

  if (error) {
    setFatal(friendlyDataError(error));
    return;
  }
  if (!data) {
    setFatal('Профіль не знайдено. Зверніться до адміністратора.');
    return;
  }

  state.profile = data;
  el('app-loading').hidden = true;

  if (data.is_blocked) {
    el('app').hidden = true;
    el('blocked-screen').hidden = false;
    el('blocked-email').textContent = state.user.email || '';
    return;
  }

  el('app').hidden = false;
  render();
  await setupCrud({ user: state.user, profile: data });
}

async function saveProfile(event) {
  event.preventDefault();
  setProfileMessage('none', '');

  const fullName = el('profile-name').value.trim();
  const error = validateFullName(fullName);
  if (error) {
    setProfileMessage('error', error);
    return;
  }

  const payload = { full_name: fullName };

  const button = el('profile-save');
  setBusy(button, true);
  const { data, error: dbError } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', state.user.id)
    .select('id, full_name, role, is_blocked')
    .single();
  setBusy(button, false);

  if (dbError) {
    setProfileMessage('error', friendlyDataError(dbError));
    return;
  }

  state.profile = data;
  render();
  setProfileMessage('success', 'Зміни збережено.');
  await refreshProfiles();

  if (data.is_blocked) {
    el('app').hidden = true;
    el('blocked-screen').hidden = false;
  }
}

async function logout() {
  const button = el('logout-btn');
  setBusy(button, true, 'Вихід…');
  const { error } = await supabase.auth.signOut();
  if (error) {
    setBusy(button, false);
    setProfileMessage('error', friendlyDataError(error));
    return;
  }
  window.location.replace('./pages/login.html');
}

el('profile-form').addEventListener('submit', saveProfile);
el('logout-btn').addEventListener('click', logout);
el('blocked-logout').addEventListener('click', logout);

(async () => {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      setFatal('Не вдалося перевірити сесію. Оновіть сторінку.');
      return;
    }
    if (!data.session) {
      window.location.replace('./pages/login.html');
      return;
    }
    state.user = data.session.user;
    await loadProfile();
  } catch (error) {
    console.error('[init]', error);
    setFatal('Не вдалося завантажити застосунок. Перевірте з’єднання й оновіть сторінку.');
  }

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session) {
      window.location.replace('./pages/login.html');
    } else if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && !state.profile) {
      state.user = session.user;
      loadProfile();
    }
  });
})();
