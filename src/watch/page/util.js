// Small things the watch page's parts share.

export const clock = (time, seconds = false) => new Date(time).toLocaleTimeString([], {
  hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}),
});

export async function getJson(url, init) {
  const response = await fetch(url, { cache: 'no-store', ...init });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/** How long ago, in a word or two. */
export function ago(time) {
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)}h ago`;
  return `${Math.round(minutes / (24 * 60))}d ago`;
}

export const FOLLOW = '?follow';
export const addressOf = (name) => `?file=${encodeURIComponent(name)}`;

/** A time to show in full: the clock today, with the day before that. */
export const fullTime = (time) => (new Date(time).toDateString() === new Date().toDateString()
  ? clock(time, true) : new Date(time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }));
