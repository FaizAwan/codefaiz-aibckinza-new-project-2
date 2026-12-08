// Dashboard shell: session check, sidebar routing, module lists and details, profile and logout.
(function () {
  const ROLE_LABELS = {
    superadmin: 'Platform owner', admin: 'Hospital admin', doctor: 'Doctor', nurse: 'Ward nurse',
    lab: 'Lab technician', pharmacist: 'Pharmacist', cashier: 'Billing officer', patient: 'Patient',
  };

  // Which modules use crud.php as their data table, and which fields to show.
  const CRUD_MODULES = {
    opd: { table: 'doctors', title: 'OPD (doctors and fees)', cols: ['full_name', 'specialty', 'opd_fee'] },
    'wards-beds': { table: 'beds', title: 'Wards and beds', cols: ['bed_number', 'status'] },
    'lab-tests': { table: 'lab_tests', title: 'Lab tests', cols: ['test_name', 'price', 'status'] },
    pharmacy: { table: 'medicines', title: 'Pharmacy stock', cols: ['name', 'unit_price', 'stock'] },
  };

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const $ = (id) => document.getElementById(id);
  const viewRoot = $('viewRoot');
  const loading = $('dashLoading');
  let CSRF_TOKEN = '';
  let currentUser = null;

  // Always drop any credentials that may be in the address bar.
  if (location.search) history.replaceState(null, '', location.pathname);

  function toast(message, type = 'success') {
    const t = $('toast');
    t.className = 'toast show toast-' + type;
    t.textContent = message;
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('show'), 3500);
  }

  // Wraps api() and sends guests back to login on 401.
  async function call(url, options) {
    try {
      return await api(url, options);
    } catch (err) {
      if (/log in/i.test(err.message)) {
        location.replace('../login.html');
      }
      throw err;
    }
  }

  function setActive(view) {
    document.querySelectorAll('.sidebar a[data-view]').forEach((a) => {
      const on = a.dataset.view === view;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  function skeleton() {
    viewRoot.innerHTML = `
      <div class="dash-skeleton" role="status" aria-live="polite">
        <span class="visually-hidden">Loading...</span>
        <div class="skeleton-line skeleton-title"></div>
        <div class="skeleton-line"></div>
        <div class="skeleton-line"></div>
      </div>`;
  }

  function errorState(message, retry) {
    viewRoot.innerHTML = `
      <div class="card empty-state-card">
        <h2>Something went wrong</h2>
        <p>${esc(message)}</p>
        <button class="btn" type="button" id="retryBtn">Try again</button>
      </div>`;
    $('retryBtn').addEventListener('click', retry);
  }

  function emptyState(title, text) {
    return `<div class="card empty-state-card"><h2>${esc(title)}</h2><p>${esc(text)}</p></div>`;
  }

  // ---------- Overview ----------
  async function renderOverview() {
    skeleton();
    try {
      const { data } = await call(API('crud.php?action=dashboard'));
      const cards = [
        ['Patients', data.patients, '#opd'],
        ['Doctors', data.doctors, '#opd'],
        ['Free beds', data.beds_free, '#wards-beds'],
        ['Occupied beds', data.beds_occupied, '#wards-beds'],
        ['Admitted now', data.admitted, '#admission-discharge'],
        ['Lab pending', data.lab_pending, '#lab-tests'],
        ['Revenue (paid)', formatPKR(data.revenue), '#final-bill'],
      ];
      viewRoot.innerHTML = `
        <section class="dash-welcome">
          <p class="eyebrow">Overview</p>
          <h1>Welcome back, ${esc(String(currentUser.name || '').split(/\s+/)[0] || 'there')}</h1>
          <p>A quick view of your hospital today. Select a card to open its module.</p>
        </section>
        <div class="grid grid-4">
          ${cards.map(([label, value, href]) => `
            <a class="card stat-card stat-link" href="${href}">
              <span class="stat-label">${esc(label)}</span>
              <span class="stat-value">${esc(value)}</span>
            </a>`).join('')}
        </div>`;
    } catch (err) {
      errorState(err.message, renderOverview);
    }
  }

  // ---------- Module list (crud.php backed) ----------
  async function renderCrudModule(view) {
    const mod = CRUD_MODULES[view];
    skeleton();
    try {
      const { data } = await call(API('crud.php?table=' + mod.table + '&action=list'));
      const head = mod.cols.map((c) => `<th scope="col">${esc(c.replace(/_/g, ' '))}</th>`).join('');
      const rows = data.map((row) => `
        <tr>
          ${mod.cols.map((c) => `<td data-label="${esc(c.replace(/_/g, ' '))}">${esc(row[c])}</td>`).join('')}
        </tr>`).join('');
      viewRoot.innerHTML = `
        <section class="dash-welcome">
          <p class="eyebrow">Module</p>
          <h1>${esc(mod.title)}</h1>
          <p>${data.length} record(s). Newest first.</p>
        </section>
        ${data.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr>${head}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : emptyState('No records yet', 'Records added by your team will appear here.')}`;
    } catch (err) {
      errorState(err.message, () => renderCrudModule(view));
    }
  }

  // ---------- Admissions (admissions.php backed) ----------
  async function renderAdmissions() {
    skeleton();
    try {
      const { data } = await call(API('admissions.php?action=list'));
      const rows = data.map((a) => `
        <tr>
          <td data-label="Patient">${esc(a.patient)}</td>
          <td data-label="Ward">${esc(a.ward)} / ${esc(a.bed_number)}</td>
          <td data-label="Doctor">${esc(a.doctor || '-')}</td>
          <td data-label="Status"><span class="badge ${a.discharged_at ? 'badge-green' : 'badge-amber'}">${a.discharged_at ? 'Discharged' : 'Admitted'}</span></td>
          <td data-label="Action">${a.discharged_at ? '-' : `<button class="btn btn-sm btn-danger" type="button" data-discharge="${esc(a.id)}">Discharge</button>`}</td>
        </tr>`).join('');
      viewRoot.innerHTML = `
        <section class="dash-welcome">
          <p class="eyebrow">Module</p>
          <h1>Admission and discharge</h1>
          <p>Discharging frees the bed for the next patient.</p>
        </section>
        <div id="admAlert" class="alert" role="status"></div>
        ${data.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th scope="col">Patient</th><th scope="col">Bed</th><th scope="col">Doctor</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : emptyState('No admissions yet', 'Admitted patients will be listed here.')}`;

      viewRoot.querySelectorAll('[data-discharge]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Discharge this patient and free the bed?')) return;
          btn.disabled = true;
          try {
            const res = await call(API('admissions.php?action=discharge'), {
              method: 'POST', body: { admission_id: btn.dataset.discharge },
            });
            toast(res.message);
            renderAdmissions();
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
          }
        });
      });
    } catch (err) {
      errorState(err.message, renderAdmissions);
    }
  }

  // ---------- Final bill (billing.php preview) ----------
  async function renderFinalBill() {
    viewRoot.innerHTML = `
      <section class="dash-welcome">
        <p class="eyebrow">Module</p>
        <h1>Final bill</h1>
        <p>Enter a patient ID to preview the combined bill for OPD, ward, lab and pharmacy.</p>
      </section>
      <form class="card form-inline" id="billForm" novalidate>
        <div class="field">
          <label for="billPatient">Patient ID</label>
          <input id="billPatient" name="patient_id" inputmode="numeric" required aria-describedby="billErr">
          <small class="field-error" id="billErr"></small>
        </div>
        <button class="btn" type="submit">Preview bill</button>
      </form>
      <div id="billResult"></div>`;

    $('billForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('billPatient').value.trim();
      $('billErr').textContent = '';
      if (!/^\d+$/.test(id)) { $('billErr').textContent = 'Enter a numeric patient ID.'; return; }
      try {
        const { data } = await call(API('billing.php?action=preview&patient_id=' + id));
        $('billResult').innerHTML = `
          <div class="card bill-card">
            <h2>Bill summary</h2>
            <dl class="bill-list">
              <div><dt>OPD fees</dt><dd>${formatPKR(data.opd_total)}</dd></div>
              <div><dt>Ward charges</dt><dd>${formatPKR(data.ward_total)}</dd></div>
              <div><dt>Lab tests</dt><dd>${formatPKR(data.lab_total)}</dd></div>
              <div><dt>Pharmacy</dt><dd>${formatPKR(data.pharmacy_total)}</dd></div>
              <div class="bill-total"><dt>Grand total</dt><dd>${formatPKR(data.grand_total)}</dd></div>
            </dl>
            <button class="btn btn-accent no-print" type="button" id="printBtn">Print bill</button>
          </div>`;
        $('printBtn').addEventListener('click', () => window.print());
      } catch (err) {
        $('billResult').innerHTML = `<p class="empty-state">${esc(err.message)}</p>`;
      }
    });
  }

  // ---------- Inquiries and contact messages (manage.php) ----------
  async function renderManageList(resource, title) {
    skeleton();
    try {
      const { data } = await call(API('manage.php?resource=' + resource + '&action=list'));
      const isInquiry = resource === 'inquiries';
      const rows = data.map((r) => `
        <tr>
          <td data-label="Name">${esc(r.name)}</td>
          <td data-label="Email">${esc(r.email)}</td>
          <td data-label="${isInquiry ? 'Service' : 'Date'}">${esc(isInquiry ? r.service_slug : r.created_at)}</td>
          <td data-label="Message">${esc(String(r.message).slice(0, 120))}</td>
          <td data-label="Reply"><a class="btn btn-outline btn-sm" href="mailto:${esc(r.email)}?subject=${encodeURIComponent('Re: your message to AL SHIFA HOSPITAL')}">Reply by email</a></td>
        </tr>`).join('');
      viewRoot.innerHTML = `
        <section class="dash-welcome">
          <p class="eyebrow">Inbox</p>
          <h1>${esc(title)}</h1>
          <p>${data.length} message(s). Reply opens your email app.</p>
        </section>
        ${data.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">${isInquiry ? 'Service' : 'Date'}</th><th scope="col">Message</th><th scope="col">Reply</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : emptyState('Nothing here yet', 'Messages from your website forms will appear here.')}`;
    } catch (err) {
      errorState(err.message, () => renderManageList(resource, title));
    }
  }

  // ---------- Profile ----------
  function renderProfile() {
    viewRoot.innerHTML = `
      <section class="dash-welcome">
        <p class="eyebrow">Account</p>
        <h1>Profile and settings</h1>
        <p>Update your name or change your password.</p>
      </section>
      <div class="grid grid-2">
        <form class="card" id="profileForm" novalidate>
          <h2>Your details</h2>
          <div class="field">
            <label for="pName">Full name</label>
            <input id="pName" name="name" maxlength="120" required value="${esc(currentUser.name)}" aria-describedby="pNameErr">
            <small class="field-error" id="pNameErr"></small>
          </div>
          <div class="field"><span class="stat-label">Role</span><p>${esc(ROLE_LABELS[currentUser.role] || currentUser.role)}</p></div>
          <button class="btn" type="submit">Save name</button>
        </form>
        <form class="card" id="passForm" novalidate>
          <h2>Change password</h2>
          <div class="field">
            <label for="curPass">Current password</label>
            <input id="curPass" type="password" name="current_password" autocomplete="current-password" required>
          </div>
          <div class="field">
            <label for="newPass">New password (min 8 characters)</label>
            <input id="newPass" type="password" name="new_password" autocomplete="new-password" minlength="8" required aria-describedby="newPassErr">
            <small class="field-error" id="newPassErr"></small>
          </div>
          <button class="btn" type="submit">Change password</button>
        </form>
      </div>`;

    $('profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('pName').value.trim();
      $('pNameErr').textContent = '';
      if (!name) { $('pNameErr').textContent = 'Enter your name.'; return; }
      try {
        const res = await call(API('auth/profile.php'), { method: 'POST', body: { name } });
        currentUser = res.user;
        $('topUser').textContent = currentUser.name;
        toast(res.message);
      } catch (err) { toast(err.message, 'error'); }
    });

    $('passForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('newPassErr').textContent = '';
      if ($('newPass').value.length < 8) { $('newPassErr').textContent = 'Use at least 8 characters.'; return; }
      try {
        const res = await call(API('auth/profile.php'), {
          method: 'POST',
          body: { current_password: $('curPass').value, new_password: $('newPass').value },
        });
        toast(res.message);
        $('passForm').reset();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  // ---------- Router ----------
  const VIEWS = {
    overview: renderOverview,
    'admission-discharge': renderAdmissions,
    'final-bill': renderFinalBill,
    inquiries: () => renderManageList('inquiries', 'Service inquiries'),
    contacts: () => renderManageList('contacts', 'Contact messages'),
    profile: renderProfile,
  };
  Object.keys(CRUD_MODULES).forEach((k) => { VIEWS[k] = () => renderCrudModule(k); });

  function route() {
    const view = (location.hash || '#overview').slice(1);
    const render = VIEWS[view] || VIEWS.overview;
    setActive(VIEWS[view] ? view : 'overview');
    viewRoot.hidden = false;
    render();
    $('sidebar').classList.remove('open');
    $('menuBtn').setAttribute('aria-expanded', 'false');
  }

  // Mobile menu toggle
  $('menuBtn').addEventListener('click', () => {
    const open = $('sidebar').classList.toggle('open');
    $('menuBtn').setAttribute('aria-expanded', String(open));
  });

  $('logoutBtn').addEventListener('click', async () => {
    try { await api(API('auth/logout.php'), { method: 'POST' }); } catch (_) { /* leave anyway */ }
    location.replace('../login.html');
  });

  window.addEventListener('hashchange', route);

  // Verify the session before showing anything. Guests go to login.
  async function init() {
    try {
      const res = await fetch(API('auth/me.php'), { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) { location.replace('../login.html'); return; }
      currentUser = data.user;
      CSRF = data.csrf || '';
      CSRF_TOKEN = CSRF;
      $('topUser').textContent = currentUser.name || 'Signed in';
      document.title = (ROLE_LABELS[currentUser.role] || 'Dashboard') + ' - AL SHIFA HOSPITAL';
      loading.hidden = true;
      viewRoot.hidden = false;
      route();
    } catch (_) {
      loading.innerHTML = '<p class="empty-state">A network problem stopped the dashboard from loading. Please refresh.</p>';
    }
  }

  init();
})();