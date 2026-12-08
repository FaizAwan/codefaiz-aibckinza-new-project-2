// Shared helpers used by every page: fetch wrapper with CSRF, alerts, modal, escaping.
const API = (path) => './api/' + path; // relative URL, works in sub-folders

let CSRF = '';

// Call once per page to fetch the CSRF token.
async function initSession() {
  const res = await fetch(API('auth/me.php'), { credentials: 'same-origin' });
  const data = await res.json();
  CSRF = data.csrf || '';
  return data.user;
}

// JSON request helper. Throws on error so callers can show messages.
async function api(url, options = {}) {
  const opts = {
    method: options.method || 'GET',
    credentials: 'same-origin',
    headers: { 'Accept': 'application/json' },
  };
  if (opts.method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.headers['X-CSRF-Token'] = CSRF;
    opts.body = JSON.stringify(options.body || {});
  }
  const res = await fetch(url, opts);
  let data = {};
  try { data = await res.json(); } catch (_) { /* non-JSON */ }
  if (!res.ok || data.ok === false) {
    const msg = data.error || 'Something went wrong. Please try again.';
    if (res.status === 401) { setTimeout(() => location.href = 'login.html', 900); }
    throw new Error(msg);
  }
  return data;
}

// Escape user text before inserting into HTML (prevents XSS).
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function showAlert(el, message, type = 'success') {
  el.className = 'alert show alert-' + type;
  el.textContent = message;
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 4000);
}

function formatPKR(n) {
  return 'PKR ' + Number(n || 0).toLocaleString('en-PK');
}

// Mobile menu toggle (used on public site and app)
function bindNavToggle() {
  const btn = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  const side = document.querySelector('.sidebar');
  if (btn) btn.addEventListener('click', () => {
    (links || side)?.classList.toggle('open');
  });
}

document.addEventListener('DOMContentLoaded', bindNavToggle);