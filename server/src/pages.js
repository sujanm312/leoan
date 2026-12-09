import crypto from 'node:crypto';
import { db, saveHistory } from './db.js';

export const getPages = () => db.pages.all();
export async function savePages(list) {
  await saveHistory('pages', '', db.pages.all());
  await db.pages.replaceAll(list);
}

export const getMessages = () => db.messages.all();
export async function addMessage(m) {
  const clean = (v, n) => String(v ?? '').trim().slice(0, n);
  const msg = {
    id: crypto.randomUUID(), at: new Date().toISOString(), read: false,
    name: clean(m.name, 80), email: clean(m.email, 120).toLowerCase(), phone: clean(m.phone, 20),
    topic: clean(m.topic, 40), orderNumber: clean(m.orderNumber, 20), message: clean(m.message, 3000),
    source: clean(m.source, 30) || 'contact page',
    // appointment requests from the chat
    preferredDate: clean(m.preferredDate, 20), preferredTime: clean(m.preferredTime, 30), mode: clean(m.mode, 40),
  };
  const errors = {};
  if (msg.name.length < 2) errors.name = 'Please enter your name';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(msg.email)) errors.email = 'Please enter a valid email';
  if (msg.topic === 'Appointment') {
    if (!/^[6-9]\d{9}$/.test(msg.phone.replace(/\D/g, '').slice(-10))) errors.phone = 'Please enter a valid 10-digit mobile number';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(msg.preferredDate) || new Date(msg.preferredDate) < new Date(new Date().toDateString())) errors.preferredDate = 'Please choose a date from today onwards';
    if (!msg.preferredTime) errors.preferredTime = 'Please choose a time';
    if (!msg.message) msg.message = 'Appointment request';
  } else if (msg.message.length < 5) errors.message = 'Please write a short message';
  if (Object.keys(errors).length) return { errors };
  await db.messages.upsert(msg);
  return { msg };
}
export const updateMessage = (id, patch) => db.messages.update(id, (m) => ({ ...m, ...patch }));
export const deleteMessage = (id) => db.messages.remove(id);
