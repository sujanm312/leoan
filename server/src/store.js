import { defaultHome } from './defaultHome.js';
import { getDoc, setDoc } from './db.js';

// Home page content (header, menu, sections, footer) — one document in MySQL, earlier versions kept in `history`.
export function readHome() {
  return getDoc('home') || structuredClone(defaultHome);
}

export function writeHome(data) {
  return setDoc('home', data, { keepHistory: true });
}
