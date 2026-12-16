import {
  listEquipment,
  listBookings,
  listProfiles,
  createEquipment,
  updateEquipment,
  deleteEquipment,
  createBooking,
  updateBooking,
  deleteBooking,
  updateUserAccess,
} from './data.js';
import { friendlyDataError } from './messages.js';
import {
  validateShortText,
  validateInt,
  validateDate,
  validateDateRange,
} from './validation.js';

const el = (id) => document.getElementById(id);

const state = {
  user: null,
  profile: null,
  equipment: [],
  bookings: [],
  profiles: [],
};

let bound = false;
let confirmState = null;

const BOOKING_STATUS_LABELS = {
  pending: 'Очікує',
  approved: 'Схвалено',
  rejected: 'Відхилено',
  returned: 'Повернуто',
};

const EQUIPMENT_STATUS_LABELS = {
  available: 'Доступне',
  maintenance: 'Обслуговування',
  retired: 'Списане',
};

const isAdmin = () => state.profile?.role === 'admin';
const isAvailable = (item) => item.status === 'available' && item.available_quantity > 0;

export function applyRole(profile) {
  const admin = profile?.role === 'admin';

  document.querySelectorAll('.admin-only').forEach((node) => {
    node.hidden = !admin;
  });

  const equipmentAdd = el('equipment-add-btn');
  if (equipmentAdd) equipmentAdd.hidden = !admin;

  const bookingAdd = el('booking-add-btn');
  if (bookingAdd) bookingAdd.hidden = admin;

  const userColumn = el('bookings-user-column');
  if (userColumn) userColumn.hidden = !admin;

  const scope = el('bookings-scope');
  if (scope) {
    scope.textContent = admin
      ? 'Усі заявки користувачів і керування статусами.'
      : 'Історія ваших заявок та їхніх статусів.';
  }

  const hint = el('profile-hint');
  if (hint) {
    hint.textContent = admin
      ? 'Швидка зміна імені. Керування ролями та блокуванням — в адмінському розділі нижче.'
      : 'Швидка зміна імені.';
  }
}

export async function setupCrud({ user, profile }) {
  state.user = user;
  state.profile = profile;
  bindEvents();

  await Promise.all([
    loadEquipment(),
    loadBookings(),
    isAdmin() ? loadProfiles() : Promise.resolve(),
  ]);
}

export async function refreshProfiles() {
  if (!isAdmin()) return;
  await Promise.all([loadProfiles(), loadBookings()]);
}

function bindEvents() {
  if (bound) return;
  bound = true;

  ['equipment-search', 'equipment-category', 'equipment-availability'].forEach((id) => {
    const node = el(id);
    if (node) node.addEventListener('input', renderEquipment);
  });

  el('equipment-add-btn').addEventListener('click', () => openEquipmentDialog());
  el('booking-add-btn').addEventListener('click', () => openBookingDialog());

  el('equipment-tbody').addEventListener('click', onEquipmentClick);
  el('bookings-tbody').addEventListener('click', onBookingClick);
  el('bookings-tbody').addEventListener('change', onBookingChange);
  el('users-tbody').addEventListener('click', onUsersClick);
  el('users-tbody').addEventListener('change', onUsersChange);

  el('equipment-form').addEventListener('submit', submitEquipment);
  el('booking-form').addEventListener('submit', submitBooking);
  el('booking-equipment').addEventListener('change', syncBookingQuantityLimit);

  document.querySelectorAll('[data-close-dialog]').forEach((button) => {
    button.addEventListener('click', () => closeDialog(button.closest('dialog')));
  });

  document.querySelectorAll('dialog.modal').forEach((dialog) => {
    dialog.addEventListener('close', () => {
      setDialogError(dialog, '');
      const submit = dialog.querySelector('button[type="submit"]');
      if (submit) setBusy(submit, false);
    });
  });
}

/* ---------- Presentation helpers ---------- */

function setLine(id, text, kind = '') {
  const node = el(id);
  if (!node) return;
  node.textContent = text;
  node.classList.toggle('state-error', kind === 'error');
  node.classList.toggle('state-success', kind === 'success');
}

function cell(text, className = '') {
  const td = document.createElement('td');
  if (className) td.className = className;
  td.textContent = text ?? '';
  return td;
}

function pill(text, kind = '') {
  const span = document.createElement('span');
  span.className = `pill${kind ? ` pill-${kind}` : ''}`;
  span.textContent = text;
  return span;
}

function actionButton(label, action, id, extraClass = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `btn btn-ghost btn-sm${extraClass ? ` ${extraClass}` : ''}`;
  button.textContent = label;
  button.dataset.action = action;
  button.dataset.id = String(id);
  return button;
}

function setBusy(button, busy, busyText = 'Зберігаємо…') {
  if (!button) return;
  if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
  button.disabled = busy;
  button.setAttribute('aria-busy', busy ? 'true' : 'false');
  button.textContent = busy ? busyText : button.dataset.originalText;
}

function setDialogError(dialog, message) {
  const node = dialog?.querySelector('[data-dialog-error]');
  if (node) node.textContent = message || '';
}

function openDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

function armConfirm(button, key) {
  if (confirmState?.key === key) {
    const previous = confirmState;
    confirmState = null;
    previous.button.classList.remove('btn-danger');
    return true;
  }

  resetConfirm();
  confirmState = { key, button, text: button.textContent };
  button.dataset.originalText = button.textContent;
  button.textContent = 'Підтвердити?';
  button.classList.add('btn-danger');
  return false;
}

function resetConfirm() {
  if (!confirmState) return;
  const { button, text } = confirmState;
  button.textContent = text;
  button.classList.remove('btn-danger');
  delete button.dataset.originalText;
  confirmState = null;
}

function formatDate(value) {
  if (!value) return '—';
  const raw = String(value).slice(0, 10);
  const [year, month, day] = raw.split('-');
  return year && month && day ? `${day}.${month}.${year}` : raw;
}

function equipmentTitle(id) {
  return state.equipment.find((item) => item.id === id)?.title || `#${id}`;
}

/* ---------- Loaders ---------- */

async function loadEquipment() {
  setLine('equipment-state', 'Завантаження каталогу…');
  try {
    state.equipment = await listEquipment();
    renderEquipment();
    if (state.bookings.length) renderBookings();
  } catch (error) {
    setLine('equipment-state', friendlyDataError(error), 'error');
  }
}

async function loadBookings() {
  setLine('bookings-state', 'Завантаження заявок…');
  try {
    state.bookings = await listBookings();
    renderBookings();
  } catch (error) {
    setLine('bookings-state', friendlyDataError(error), 'error');
  }
}

async function loadProfiles() {
  setLine('users-state', 'Завантаження профілів…');
  try {
    state.profiles = await listProfiles();
    renderUsers();
    if (state.bookings.length) renderBookings();
  } catch (error) {
    setLine('users-state', friendlyDataError(error), 'error');
  }
}

/* ---------- Equipment ---------- */

function renderEquipment() {
  const searchNode = el('equipment-search');
  const categoryNode = el('equipment-category');
  const availabilityNode = el('equipment-availability');

  const previousCategory = categoryNode.value || 'all';
  const categories = [...new Set(state.equipment.map((item) => item.category).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'uk'));

  categoryNode.replaceChildren();
  categoryNode.add(new Option('Усі категорії', 'all'));
  categories.forEach((category) => categoryNode.add(new Option(category, category)));
  categoryNode.value = categories.includes(previousCategory) ? previousCategory : 'all';

  const search = (searchNode.value || '').trim().toLocaleLowerCase('uk');
  const category = categoryNode.value;
  const availability = availabilityNode.value;

  const visible = state.equipment.filter((item) => {
    if (search && !String(item.title).toLocaleLowerCase('uk').includes(search)) return false;
    if (category !== 'all' && item.category !== category) return false;
    if (availability === 'available' && !isAvailable(item)) return false;
    if (availability === 'unavailable' && isAvailable(item)) return false;
    return true;
  });

  const tbody = el('equipment-tbody');
  tbody.replaceChildren();

  if (!visible.length) {
    setLine(
      'equipment-state',
      state.equipment.length
        ? 'Немає обладнання за вибраними фільтрами.'
        : 'Каталог поки порожній.'
    );
    return;
  }

  setLine('equipment-state', `Показано ${visible.length} з ${state.equipment.length}.`);

  visible.forEach((item) => {
    const row = document.createElement('tr');
    row.append(
      cell(item.title),
      cell(item.category),
      cell(`${item.available_quantity} / ${item.total_quantity}`)
    );

    const statusCell = document.createElement('td');
    if (item.status === 'available') {
      statusCell.append(
        pill(item.available_quantity > 0 ? 'Доступне' : 'Немає в наявності',
          item.available_quantity > 0 ? 'available' : 'warning')
      );
    } else {
      statusCell.append(
        pill(EQUIPMENT_STATUS_LABELS[item.status] || item.status,
          item.status === 'retired' ? 'neutral' : 'warning')
      );
    }
    row.append(statusCell);

    const actions = document.createElement('td');
    if (isAdmin()) {
      actions.append(
        actionButton('Редагувати', 'equipment-edit', item.id),
        actionButton('Видалити', 'equipment-delete', item.id, 'btn-danger')
      );
    } else {
      actions.textContent = '—';
    }
    row.append(actions);
    tbody.append(row);
  });
}

async function onEquipmentClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const id = Number(button.dataset.id);
  const item = state.equipment.find((entry) => entry.id === id);
  if (!item) return;

  if (button.dataset.action === 'equipment-edit') {
    resetConfirm();
    openEquipmentDialog(item);
    return;
  }

  if (button.dataset.action === 'equipment-delete') {
    await deleteWithConfirm({
      button,
      key: `equipment:${id}`,
      remove: () => deleteEquipment(id),
      reload: async () => {
        await Promise.all([loadEquipment(), loadBookings()]);
      },
      stateId: 'equipment-state',
    });
  }
}

function openEquipmentDialog(item = null) {
  const dialog = el('equipment-dialog');
  const form = el('equipment-form');
  form.reset();
  setDialogError(dialog, '');

  el('equipment-dialog-title').textContent = item ? 'Редагувати обладнання' : 'Нове обладнання';
  form.elements['id'].value = item?.id ?? '';
  form.elements['title'].value = item?.title ?? '';
  form.elements['category'].value = item?.category ?? '';
  form.elements['status'].value = item?.status ?? 'available';
  form.elements['total_quantity'].value = item?.total_quantity ?? '';
  form.elements['available_quantity'].value = item?.available_quantity ?? '';

  openDialog(dialog);
}

async function submitEquipment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const dialog = form.closest('dialog');
  setDialogError(dialog, '');

  const id = form.elements['id'].value;
  const values = {
    title: form.elements['title'].value.trim(),
    category: form.elements['category'].value.trim(),
    status: form.elements['status'].value,
    total_quantity: form.elements['total_quantity'].value,
    available_quantity: form.elements['available_quantity'].value,
  };

  const titleError = validateShortText(values.title, 'назву', 120);
  const categoryError = validateShortText(values.category, 'категорію', 60);
  const totalError = validateInt(values.total_quantity, 'загальну кількість', { min: 0 });
  const availableError = validateInt(values.available_quantity, 'доступну кількість', {
    min: 0,
    max: totalError ? Infinity : Number(values.total_quantity),
  });

  const validationError = [titleError, categoryError, totalError, availableError].find(Boolean);
  if (validationError) {
    setDialogError(dialog, validationError);
    return;
  }
  if (!(values.status in EQUIPMENT_STATUS_LABELS)) {
    setDialogError(dialog, 'Виберіть коректний стан обладнання.');
    return;
  }

  values.total_quantity = Number(values.total_quantity);
  values.available_quantity = Number(values.available_quantity);

  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true);
  try {
    if (id) await updateEquipment(Number(id), values);
    else await createEquipment(values);
    closeDialog(dialog);
    await Promise.all([loadEquipment(), loadBookings()]);
  } catch (error) {
    setDialogError(dialog, friendlyDataError(error));
  } finally {
    setBusy(button, false);
  }
}

/* ---------- Bookings ---------- */

function renderBookings() {
  const tbody = el('bookings-tbody');
  tbody.replaceChildren();

  if (!state.bookings.length) {
    setLine('bookings-state', 'Заявок поки немає.');
    return;
  }

  setLine('bookings-state', `Знайдено заявок: ${state.bookings.length}.`);
  const profileNames = new Map(state.profiles.map((profile) => [profile.id, profile.full_name]));
  const admin = isAdmin();

  state.bookings.forEach((booking) => {
    const row = document.createElement('tr');
    row.dataset.id = String(booking.id);
    row.append(
      cell(`#${booking.id}`),
      cell(equipmentTitle(booking.equipment_id)),
      cell(String(booking.quantity)),
      cell(`${formatDate(booking.reserved_from)} — ${formatDate(booking.reserved_until)}`)
    );

    const statusCell = document.createElement('td');
    if (admin) {
      const select = document.createElement('select');
      select.className = 'select-sm';
      select.dataset.action = 'booking-status';
      select.setAttribute('aria-label', `Статус заявки #${booking.id}`);
      Object.entries(BOOKING_STATUS_LABELS).forEach(([value, label]) => {
        select.add(new Option(label, value));
      });
      select.value = booking.status;
      statusCell.append(select);
    } else {
      const kind = {
        pending: 'warning',
        approved: 'available',
        rejected: 'danger',
        returned: 'neutral',
      }[booking.status];
      statusCell.append(pill(BOOKING_STATUS_LABELS[booking.status] || booking.status, kind));
    }
    row.append(statusCell);

    if (admin) row.append(cell(profileNames.get(booking.user_id) || '—'));

    const actions = document.createElement('td');
    if (admin) {
      actions.append(actionButton('Видалити', 'booking-delete', booking.id, 'btn-danger'));
    } else if (booking.status === 'pending') {
      actions.append(
        actionButton('Редагувати', 'booking-edit', booking.id),
        actionButton('Скасувати', 'booking-cancel', booking.id, 'btn-danger')
      );
    } else {
      actions.textContent = '—';
    }
    row.append(actions);
    tbody.append(row);
  });
}

async function onBookingClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const id = Number(button.dataset.id);
  const booking = state.bookings.find((entry) => entry.id === id);
  if (!booking) return;

  if (button.dataset.action === 'booking-edit') {
    resetConfirm();
    openBookingDialog(booking);
    return;
  }

  if (button.dataset.action === 'booking-cancel' || button.dataset.action === 'booking-delete') {
    await deleteWithConfirm({
      button,
      key: `booking:${id}`,
      remove: () => deleteBooking(id),
      reload: loadBookings,
      stateId: 'bookings-state',
    });
  }
}

async function onBookingChange(event) {
  const select = event.target.closest('select[data-action="booking-status"]');
  if (!select) return;

  const id = Number(select.closest('tr').dataset.id);
  const status = select.value;
  const original = state.bookings.find((entry) => entry.id === id)?.status;
  if (status === original) return;

  resetConfirm();
  select.disabled = true;
  try {
    await updateBooking(id, { status });
    await loadBookings();
  } catch (error) {
    select.value = original;
    select.disabled = false;
    setLine('bookings-state', friendlyDataError(error), 'error');
  }
}

function openBookingDialog(item = null) {
  const dialog = el('booking-dialog');
  const form = el('booking-form');
  form.reset();
  setDialogError(dialog, '');

  const editing = Boolean(item);
  const options = state.equipment.filter((entry) => editing || isAvailable(entry));
  const select = form.elements['equipment_id'];
  select.replaceChildren();
  options.forEach((entry) => {
    select.add(new Option(`${entry.title} — доступно ${entry.available_quantity}`, String(entry.id)));
  });

  el('booking-dialog-title').textContent = editing ? 'Редагувати заявку' : 'Нова заявка';
  form.elements['id'].value = item?.id ?? '';
  if (options.length) {
    select.value = String(item?.equipment_id ?? options[0].id);
  }
  form.elements['quantity'].value = item?.quantity ?? 1;
  form.elements['reserved_from'].value = item ? String(item.reserved_from).slice(0, 10) : '';
  form.elements['reserved_until'].value = item ? String(item.reserved_until).slice(0, 10) : '';

  syncBookingQuantityLimit();

  if (!options.length) {
    setDialogError(dialog, 'Немає доступного обладнання для нової заявки.');
  }
  openDialog(dialog);
}

function syncBookingQuantityLimit() {
  const select = el('booking-equipment');
  const quantity = el('booking-quantity');
  const item = state.equipment.find((entry) => String(entry.id) === select.value);
  quantity.max = item ? String(item.available_quantity) : '';
  if (item && Number(quantity.value) > item.available_quantity) {
    quantity.value = String(Math.max(item.available_quantity, 1));
  }
}

async function submitBooking(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const dialog = form.closest('dialog');
  setDialogError(dialog, '');

  const id = form.elements['id'].value;
  const equipmentId = Number(form.elements['equipment_id'].value);
  const quantityRaw = form.elements['quantity'].value;
  const reservedFrom = form.elements['reserved_from'].value;
  const reservedUntil = form.elements['reserved_until'].value;
  const item = state.equipment.find((entry) => entry.id === equipmentId);

  const errors = [
    item ? null : 'Виберіть обладнання.',
    item && !id && !isAvailable(item) ? 'Обране обладнання недоступне для бронювання.' : null,
    validateInt(quantityRaw, 'кількість', { min: 1, max: item?.available_quantity ?? Infinity }),
    validateDate(reservedFrom, 'дату початку'),
    validateDate(reservedUntil, 'дату завершення'),
    reservedFrom && reservedUntil ? validateDateRange(reservedFrom, reservedUntil) : null,
  ];

  const validationError = errors.find(Boolean);
  if (validationError) {
    setDialogError(dialog, validationError);
    return;
  }

  const values = {
    equipment_id: equipmentId,
    quantity: Number(quantityRaw),
    reserved_from: reservedFrom,
    reserved_until: reservedUntil,
  };

  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true);
  try {
    if (id) {
      await updateBooking(Number(id), values);
    } else {
      await createBooking({ ...values, user_id: state.user.id, status: 'pending' });
    }
    closeDialog(dialog);
    await Promise.all([loadBookings(), loadEquipment()]);
  } catch (error) {
    setDialogError(dialog, friendlyDataError(error));
  } finally {
    setBusy(button, false);
  }
}

/* ---------- User settings (admin only) ---------- */

function renderUsers() {
  const tbody = el('users-tbody');
  tbody.replaceChildren();

  if (!state.profiles.length) {
    setLine('users-state', 'Профілів поки немає.');
    return;
  }
  setLine('users-state', `Профілів: ${state.profiles.length}.`);

  state.profiles.forEach((profile) => {
    const row = document.createElement('tr');
    row.dataset.id = profile.id;
    const self = profile.id === state.user?.id;

    const nameCell = cell(profile.full_name || '—');
    if (self) {
      const mark = document.createElement('span');
      mark.className = 'muted-inline';
      mark.textContent = ' (ви)';
      nameCell.append(mark);
    }
    row.append(nameCell);

    const roleCell = document.createElement('td');
    const roleSelect = document.createElement('select');
    roleSelect.className = 'select-sm';
    roleSelect.dataset.role = '';
    roleSelect.setAttribute('aria-label', `Роль: ${profile.full_name || profile.id}`);
    roleSelect.add(new Option('Користувач', 'user'));
    roleSelect.add(new Option('Адміністратор', 'admin'));
    roleSelect.value = profile.role;
    roleSelect.disabled = self;
    roleCell.append(roleSelect);
    row.append(roleCell);

    const blockedCell = document.createElement('td');
    const label = document.createElement('label');
    label.className = 'check';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = profile.is_blocked;
    checkbox.dataset.blocked = '';
    checkbox.disabled = self;
    const labelText = document.createElement('span');
    labelText.dataset.blockedLabel = '';
    labelText.textContent = profile.is_blocked ? 'Заблоковано' : 'Активний';
    label.append(checkbox, labelText);
    blockedCell.append(label);
    row.append(blockedCell);

    const actions = document.createElement('td');
    if (self) {
      actions.textContent = '—';
    } else {
      actions.append(actionButton('Зберегти', 'user-save', profile.id));
    }
    row.append(actions);
    tbody.append(row);
  });
}

async function onUsersClick(event) {
  const button = event.target.closest('button[data-action="user-save"]');
  if (!button) return;

  const row = button.closest('tr');
  const role = row.querySelector('select[data-role]').value;
  const isBlocked = row.querySelector('input[data-blocked]').checked;

  resetConfirm();
  setBusy(button, true);
  try {
    await updateUserAccess(row.dataset.id, { role, is_blocked: isBlocked });
    await loadProfiles();
  } catch (error) {
    setLine('users-state', friendlyDataError(error), 'error');
  } finally {
    setBusy(button, false);
  }
}

function onUsersChange(event) {
  const checkbox = event.target.closest('input[data-blocked]');
  if (!checkbox) return;
  const text = checkbox.closest('label').querySelector('[data-blocked-label]');
  if (text) text.textContent = checkbox.checked ? 'Заблоковано' : 'Активний';
}

/* ---------- Shared mutation helper ---------- */

async function deleteWithConfirm({ button, key, remove, reload, stateId }) {
  if (!armConfirm(button, key)) return;

  setBusy(button, true, 'Видаляємо…');
  try {
    await remove();
    resetConfirm();
    await reload();
  } catch (error) {
    resetConfirm();
    setLine(stateId, friendlyDataError(error), 'error');
  } finally {
    setBusy(button, false);
  }
}
