// Small helpers for building the page's HTML.
import { createArt } from './art.js';

export const art = createArt();
export const $ = (selector) => document.querySelector(selector);
export const number = (value) => value.toLocaleString('en-US');
export const button = (action, label, kind = '', extra = '') => `<button class="btn ${kind}" data-action="${action}" ${extra}>${label}</button>`;

/** A place for a picture. paintPictures puts the canvas in once the HTML is on the page. */
export const picture = (kind, px) => `<i class="pic" data-icon="${kind}" data-size="${px}"></i>`;
export function paintPictures(root) {
  for (const el of root.querySelectorAll('[data-icon]:empty')) el.append(art.icon(el.dataset.icon, Number(el.dataset.size)));
}
/** `n` gems, as a picture and a number. */
export const gems = (n) => `<span class="gems">${picture('gem', 20)}${number(n)}</span>`;
