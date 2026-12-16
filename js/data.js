import { supabase } from './supabase.js';

async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export const listEquipment = () =>
  unwrap(supabase.from('equipment').select('*').order('id', { ascending: true }));

export function listBookings(userId = null) {
  let query = supabase.from('bookings').select('*').order('created_at', { ascending: false });
  if (userId) query = query.eq('user_id', userId);
  return unwrap(query);
}

export const listProfiles = () =>
  unwrap(
    supabase
      .from('profiles')
      .select('id, full_name, role, is_blocked, created_at')
      .order('created_at', { ascending: false })
  );

export const createEquipment = (values) =>
  unwrap(supabase.from('equipment').insert(values).select().single());

export const updateEquipment = (id, values) =>
  unwrap(supabase.from('equipment').update(values).eq('id', id).select().single());

export async function deleteEquipment(id) {
  const { error } = await supabase.from('equipment').delete().eq('id', id);
  if (error) throw error;
}

export const createBooking = (values) =>
  unwrap(supabase.from('bookings').insert(values).select().single());

export const updateBooking = (id, values) =>
  unwrap(supabase.from('bookings').update(values).eq('id', id).select().single());

export async function deleteBooking(id) {
  const { error } = await supabase.from('bookings').delete().eq('id', id);
  if (error) throw error;
}

export const updateUserAccess = (id, values) =>
  unwrap(
    supabase
      .from('profiles')
      .update(values)
      .eq('id', id)
      .select('id, full_name, role, is_blocked')
      .single()
  );
