// Protected dashboard: verifies the session, renders the user, handles logout.
(function () {
  const ROLE_LABELS = {
    superadmin: 'Platform owner',
    admin: 'Hospital admin',
    doctor: 'Doctor',
    nurse: 'Ward nurse',
    lab: 'Lab technician',
    pharmacist: 'Pharmacist',
    cashier: 'Billing officer',
    patient: 'Patient',
  };

  // Quick links per role. Relative paths only, so they work under the sub-folder.
  const QUICK_LINKS = {
    admin: [
      { label: 'Manage doctors', href: '../module-detail.html?module=opd', text: 'Set doctors and OPD fees.' },
      { label: 'Wards and beds', href: '../module-detail.html?module=wards-beds', text: 'Review the bed board.' },
      { label: 'Final billing', href: '../module-detail.html?module=final-bill', text: 'Review bills and payments.' },
    ],
    doctor: [
      { label: 'OPD visits', href: '../module-detail.html?module=opd', text: 'See your visit schedule.' },
      { label: 'Lab orders', href: '../module-detail.html?module=lab-tests', text: 'Order and review tests.' },
    ],
    nurse: [
      { label: 'Wards and beds', href: '../module-detail.html?module=wards-beds', text: 'Admit, transfer and discharge.' },
    ],
    lab: [
      { label: 'Lab tests', href: '../module-detail.html?module=lab-tests', text: 'Process orders and enter results.' },
    ],
    pharmacist: [
      { label: 'Pharmacy', href: '../module-detail.html?module=pharmacy', text: 'Manage stock and dispensing.' },
    ],
    cashier: [
      { label: 'Final billing', href: '../module-detail.html?module=final-bill', text: 'Create and print final bills.' },
    ],
    patient: [
      { label: 'My services', href: '../services.html', text: 'Explore the services available to you.' },
    ],
    superadmin: [
      { label: 'Services', href: '../services.html', text: 'Review the service catalogue.' },
    ],
  };

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const loading = document.getElementById('dashLoading');
  const content = document.getElementById('dashContent');
  const alertBox = document.getElementById('dashAlert');
  const logoutBtn = document.getElementById('logoutBtn');

  // Always drop any credentials that may have been left in the address bar.
  if (location.search) history.replaceState(null, '', location.pathname);

  function render(user) {
    const firstName = String(user.name || 'there').trim().split(/\s+/)[0];
    const roleLabel = ROLE_LABELS[user.role] || 'Staff member';

    document.title = 'Dashboard - AL SHIFA HOSPITAL';
    document.getElementById('roleLabel').textContent = roleLabel;
    document.getElementById('welcomeTitle').textContent = 'Welcome back, ' + firstName;
    document.getElementById('userName').textContent = user.name || '-';
    document.getElementById('userRole').textContent = roleLabel;
    document.getElementById('userHospital').textContent =
      user.role === 'superadmin' ? 'All hospitals' : (user.hospital_name || 'Your hospital');

    const links = QUICK_LINKS[user.role] || [];
    const grid = document.getElementById('quickLinks');
    grid.innerHTML = links.length
      ? links.map((l) => `
          <a class="card related-card" href="${esc(l.href)}">
            <h3>${esc(l.label)}</h3>
            <p>${esc(l.text)}</p>
          </a>`).join('')
      : '<p class="empty-state">No quick links for your role yet. Your administrator can enable more screens.</p>';

    loading.hidden = true;
    content.hidden = false;
  }

  function showError(message) {
    loading.hidden = true;
    content.hidden = false;
    document.getElementById('welcomeTitle').textContent = 'We could not load your dashboard';
    document.getElementById('welcomeText').textContent = message;
    showAlert(alertBox, 'Please try again or log in again.', 'error');
  }

  async function checkSession() {
    try {
      // me.php returns { ok, user, csrf }. user is null when signed out.
      const res = await fetch(API('auth/me.php'), { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        // No valid session: send the visitor to login without keeping any URL data.
        location.replace('../login.html');
        return;
      }
      CSRF = data.csrf || '';
      render(data.user);
    } catch (err) {
      showError('A network problem stopped the page from loading.');
    }
  }

  logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    logoutBtn.setAttribute('aria-busy', 'true');
    try {
      await api(API('auth/logout.php'), { method: 'POST' });
    } catch (_) {
      // Even if the request fails, leave the dashboard so the user is not stuck.
    } finally {
      location.replace('../login.html');
    }
  });

  checkSession();
})();