'use strict';
const $ = (s) => document.querySelector(s);
const page = document.body.dataset.page,
  main = $('main'),
  modal = $('dialog');
const params = new URLSearchParams(location.search);
let me = null,
  timer;
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const icon = (name, size = 19) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"><use href="/icons.svg#${name}"/></svg>`;
const profileUrl = (name) => '/profile.html?u=' + encodeURIComponent(name);
function avatar(u) {
  const initials = u.displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase();
  const color = u.avatarColor;
  const [r, g, b] = color
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16));
  const foreground = r * 299 + g * 587 + b * 114 > 145000 ? '#111' : 'white';
  return `<svg class="avatar" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="${esc(color)}"/><text x="20" y="25" font-size="14" text-anchor="middle" fill="${foreground}">${esc(initials)}</text></svg>`;
}
function person(u, time = '') {
  return `<a class="row person" href="${profileUrl(u.username)}">${avatar(u)}<div><strong>${esc(u.displayName)}</strong><small>@${esc(u.username)}${time ? ' · ' + time : ''}</small></div></a>`;
}
async function api(path, method = 'GET', data) {
  const multipart = data instanceof FormData;
  const response = await fetch('/api/' + path, {
    method,
    headers: multipart ? {} : { 'Content-Type': 'application/json' },
    body: multipart ? data : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(result.error || 'Request failed.'), { status: response.status });
  return result;
}
function toast(message) {
  if (timer) clearTimeout(timer);
  const box = modal.open ? $('#dialog-message') : $('#toast');
  if (modal.open) $('#toast').textContent = '';
  box.textContent = message;
  timer = setTimeout(() => (box.textContent = ''), 3800);
}
function show(title, body) {
  modal.innerHTML = `<div class="row spread"><h2 id="dialog-title">${esc(title)}</h2><button class="square" data-act="close" aria-label="Close">${icon('x')}</button></div>${body}<div id="dialog-message" role="alert"></div>`;
  if (!modal.open) modal.showModal();
}
function header() {
  $('#bar').innerHTML = `<a class="row logo" href="/">${icon('orbit', 34)}Orbit</a>
 <form class="search row" data-form="search">${icon('search')}<input type="search" name="q" aria-label="Search posts" placeholder="Search posts and topics" maxlength="80" value="${esc(params.get('q'))}"></form>
 <div class="row user-tools">${
   me
     ? `<a class="row" href="${profileUrl(me.username)}" aria-label="My profile">${avatar(me)}<strong>${esc(me.displayName)}</strong></a>
 <button class="square" aria-label="Sign out" title="Sign out" data-act="logout">${icon('log-out')}</button>`
     : '<a class="btn secondary" href="/login.html">Sign in</a>'
 }</div>`;
}
const actions = {
  logout: async () => {
    await api('auth/logout', 'POST', {});
    location.replace('/');
  },
  close: () => modal.close(),
};
const forms = { search: (data) => location.assign('/?q=' + encodeURIComponent(data.q.trim())) };
async function run(button, work) {
  if (button?.disabled) return;
  if (button) button.disabled = true;
  try {
    await work();
  } catch (error) {
    if (error.status === 401) location.assign('/login.html');
    else toast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  e.preventDefault();
  run(button, () => actions[button.dataset.act](button.dataset.id, button));
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  run(e.submitter, () => forms[f.dataset.form](Object.fromEntries(new FormData(f)), f));
});
async function init(render) {
  try {
    try {
      me = (await api('auth/me')).user;
    } catch (error) {
      if (error.status !== 401) throw error;
    }
    header();
    await render();
  } catch (error) {
    main.innerHTML = `<div class="empty stack">${esc(error.message)}<a class="btn primary" href="/">Back to Explore</a></div>`;
  }
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
