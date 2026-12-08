// Dashboard shell: session check, sidebar routing, record management (list, create, edit, delete),
// billing preview, inbox, profile and logout. Each record type maps to crud.php or manage.php.
(function () {
  const ROLE_LABELS = {
    superadmin: 'Platform owner', admin: 'Hospital admin', doctor: 'Doctor', nurse: 'Ward nurse',
    lab: 'Lab technician', pharmacist: 'Pharmacist', cashier: 'Billing officer', patient: 'Patient',
  };

  // Record types managed through crud.php. Each one defines its columns and form fields.
  // `options` names a select that is filled from another table at form-open time.
  const RECORDS = {
    opd: {
      table: 'doctors', title: 'OPD: doctors and fees', singular: 'doctor',
      cols: [['full_name', 'Name'], ['specialty', 'Specialty'], ['opd_fee', 'OPD fee']],
      fields: [
        { name: 'full_name', label: 'Full name', required: true, max: 120 },
        { name: 'specialty', label: 'Specialty', required: true, max: 120 },
        { name: 'phone', label: 'Phone', max: 40 },
        { name: 'opd_fee', label: 'OPD fee (PKR)', type: 'number', min: 0, step: 1 },
      ],
      search: 'Search doctors by name or specialty',
    },
    'wards-beds': {
      table: 'beds', title: 'Wards and beds', singular: 'bed',
      cols: [['bed_number', 'Bed'], ['ward_name', 'Ward'], ['status', 'Status']],
      fields: [
        { name: 'ward_id', label: 'Ward', required: true, select: 'wards' },
        { name: 'bed_number', label: 'Bed number', required: true, max: 20 },
        { name: 'status', label: 'Status', select: [['free', 'Free'], ['occupied', 'Occupied'], ['maintenance', 'Maintenance']] },
      ],
      search: 'Search beds by number',
    },
    'lab-tests': {
      table: 'lab_tests', title: 'Lab tests', singular: 'lab test',
      cols: [['test_name', 'Test'], ['patient_name', 'Patient'], ['price', 'Price'], ['status', 'Status']],
      fields: [
        { name: 'patient_id', label: 'Patient', required: true, select: 'patients' },
        { name: 'test_name', label: 'Test name', required: true, max: 120 },
        { name: 'price', label: 'Price (PKR)', type: 'number', min: 0, step: 1 },
        { name: 'result', label: 'Result', max: 255 },
        { name: 'status', label: 'Status', select: [['ordered', 'Ordered'], ['done', 'Done']] },
      ],
      search: 'Search tests by name',
    },
    pharmacy: {
      table: 'medicines', title: 'Pharmacy stock', singular: 'medicine',
      cols: [['name', 'Medicine'], ['unit_price', 'Unit price'], ['stock', 'Stock']],
      fields: [
        { name: 'name', label: 'Medicine name', required: true, max: 120 },
        { name: 'unit_price', label: 'Unit price (PKR)', type: 'number', min: 0, step: 1 },
        { name: 'stock', label: 'Stock quantity', type: 'number', min: 0, step: 1 },
      ],
      search: 'Search medicines by name',
    },
    patients: {
      table: 'patients', title: 'Patients', singular: 'patient',
      cols: [['mrn', 'MRN'], ['full_name', 'Name'], ['gender', 'Gender'], ['phone', 'Phone']],
      fields: [
        { name: 'full_name', label: 'Full name', required: true, max: 120 },
        { name: 'gender', label: 'Gender', select: [['other', 'Other'], ['male', 'Male'], ['female', 'Female']] },
        { name: 'dob', label: 'Date of birth', type: 'date' },
        { name: 'phone', label: 'Phone', max: 40 },
        { name: 'address', label: 'Address', max: 255 },
      ],
      search: 'Search patients by name, MRN or phone',
    },
  };

  const CRUD_ROLE_NOTE = 'Some changes may be limited by your role.';

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const $ = (id) => document.getElementById(id);
  const viewRoot = $('viewRoot');
  const loading = $('dashLoading');
  let currentUser = null;
  let lastFocus = null;
  let lookupCache = {};

  // Always drop any credentials that may be in the address bar.
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);

  function toast(message, type = 'success') {
    const t = $('toast');
    t.className = 'toast show toast-' + type;
    t.textContent = message;
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('show'), 3500);
  }

  // Wraps api() and sends guests to login, keeping the page to return to.
  async function call(url, options) {
    try {
      return await api(url, options);
    } catch (err) {
      if (/log in/i.test(err.message)) {
        const back = (location.pathname.split('/').pop() || 'dashboard.html') + (location.hash || '#overview');
        location.replace('../login.html?next=app/' + encodeURIComponent(back).replace(/%23/g, '#'));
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
        <h1>Something went wrong</h1>
        <p>${esc(message)}</p>
        <button class="btn" type="button" id="retryBtn">Try again</button>
      </div>`;
    $('retryBtn').addEventListener('click', retry);
  }

  function emptyState(title, text, actionHtml = '') {
    return `<div class="card empty-state-card"><h2>${esc(title)}</h2><p>${esc(text)}</p>${actionHtml}</div>`;
  }

  // ---------- Overview ----------
  async function renderOverview() {
    skeleton();
    try {
      const { data } = await call(API('crud.php?action=dashboard'));
      const cards = [
        ['Patients', data.patients, '#patients'],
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
          <p>A quick view of your hospital today. Select a card to open its records.</p>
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

  // ---------- Lookups for select fields ----------
  async function lookup(kind) {
    if (lookupCache[kind]) return lookupCache[kind];
    if (kind === 'wards') {
      const { data } = await call(API('crud.php?table=wards&action=list'));
      lookupCache[kind] = data.map((w) => [w.id, w.name]);
    } else if (kind === 'patients') {
      const { data } = await call(API('crud.php?table=patients&action=list'));
      lookupCache[kind] = data.map((p) => [p.id, `${p.full_name} (${p.mrn})`]);
    }
    return lookupCache[kind];
  }

  // Looks up display names for beds (ward) and lab tests (patient) so lists show words, not IDs.
  async function enrich(key, rows) {
    if (key === 'wards-beds') {
      const wards = await lookup('wards');
      const map = new Map(wards);
      rows.forEach((r) => { r.ward_name = map.get(Number(r.ward_id)) || r.ward_id; });
    }
    if (key === 'lab-tests') {
      const patients = await lookup('patients');
      const map = new Map(patients);
      rows.forEach((r) => { r.patient_name = map.get(Number(r.patient_id)) || r.patient_id; });
    }
    return rows;
  }

  // ---------- Record list (crud.php) with search, create, edit and delete ----------
  async function renderRecords(key) {
    const rec = RECORDS[key];
    const q = new URLSearchParams(location.hash.split('?')[1] || '').get('q') || '';
    skeleton();
    try {
      lookupCache = {};
      const url = API('crud.php?table=' + rec.table + '&action=list' + (q ? '&q=' + encodeURIComponent(q) : ''));
      const { data } = await call(url);
      await enrich(key, data);
      const rows = data.map((row) => `
        <tr>
          ${rec.cols.map(([col, label]) => `<td data-label="${esc(label)}">${esc(formatCell(col, row[col]))}</td>`).join('')}
          <td data-label="Actions" class="row-actions">
            <button class="btn btn-outline btn-sm" type="button" data-edit="${esc(row.id)}">Edit<span class="visually-hidden"> ${esc(rec.singular)}</span></button>
            <button class="btn btn-danger btn-sm" type="button" data-delete="${esc(row.id)}">Delete<span class="visually-hidden"> ${esc(rec.singular)}</span></button>
          </td>
        </tr>`).join('');

      viewRoot.innerHTML = `
        <section class="dash-welcome">
          <p class="eyebrow">Records</p>
          <h1>${esc(rec.title)}</h1>
          <p>${data.length} record(s). ${esc(CRUD_ROLE_NOTE)}</p>
        </section>
        <div class="toolbar">
          <form class="search-form" id="searchForm" role="search">
            <label class="visually-hidden" for="recSearch">${esc(rec.search)}</label>
            <input type="search" id="recSearch" value="${esc(q)}" placeholder="${esc(rec.search)}">
            <button class="btn btn-outline" type="submit">Search</button>
          </form>
          <button class="btn btn-accent" type="button" id="newBtn">New ${esc(rec.singular)}</button>
        </div>
        <div id="recAlert" class="alert" role="status" aria-live="polite"></div>
        ${data.length ? `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr>${rec.cols.map(([, label]) => `<th scope="col">${esc(label)}</th>`).join('')}<th scope="col">Actions</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>` : emptyState(
          q ? 'No matches' : 'No ' + rec.singular + 's yet',
          q ? 'Try a different search term.' : 'Add your first ' + rec.singular + ' to get started.',
          q ? '' : `<button class="btn btn-accent" type="button" data-new-empty>New ${esc(rec.singular)}</button>`
        )}`;

      $('searchForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const term = $('recSearch').value.trim();
        location.hash = '#' + key + (term ? '?q=' + encodeURIComponent(term) : '');
      });
      $('newBtn').addEventListener('click', (e) => openForm(key, null, e.currentTarget));
      const emptyNew = viewRoot.querySelector('[data-new-empty]');
      if (emptyNew) emptyNew.addEventListener('click', (e) => openForm(key, null, e.currentTarget));

      viewRoot.querySelectorAll('[data-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const row = data.find((r) => String(r.id) === btn.dataset.edit);
          openForm(key, row, btn);
        });
      });
      viewRoot.querySelectorAll('[data-delete]').forEach((btn) => {
        btn.addEventListener('click', () => confirmDelete(key, btn.dataset.delete, btn));
      });
    } catch (err) {
      errorState(err.message, () => renderRecords(key));
    }
  }

  function formatCell(col, value) {
    if (col === 'opd_fee' || col === 'price' || col === 'unit_price') return formatPKR(value);
    if (col === 'status') return String(value ?? '').replace(/_/g, ' ');
    return value;
  }

  // ---------- Create / edit dialog ----------
  async function openForm(key, row, trigger) {
    const rec = RECORDS[key];
    lastFocus = trigger || document.activeElement;
    const isEdit = !!row;
    const modal = $('recModal');
    const fieldsHtml = [];
    for (const f of rec.fields) {
      const id = 'f_' + f.name;
      const value = row ? (row[f.name] ?? '') : (f.select && Array.isArray(f.select) ? f.select[0][0] : '');
      let control;
      if (f.select) {
        const options = Array.isArray(f.select) ? f.select : await lookup(f.select);
        const opts = (options || []).map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('');
        control = `<select id="${id}" name="${esc(f.name)}" ${f.required ? 'required' : ''} aria-describedby="${id}-err">
          ${f.required ? '<option value="">Choose...</option>' : ''}${opts}</select>`;
      } else {
        control = `<input id="${id}" name="${esc(f.name)}" type="${f.type || 'text'}"
          ${f.max ? `maxlength="${f.max}"` : ''} ${f.min !== undefined ? `min="${f.min}"` : ''}
          ${f.step ? `step="${f.step}"` : ''} ${f.required ? 'required' : ''}
          value="${esc(value)}" aria-describedby="${id}-err">`;
      }
      fieldsHtml.push(`
        <div class="field">
          <label for="${id}">${esc(f.label)}${f.required ? ' <span aria-hidden="true">*</span>' : ''}</label>
          ${control}
          <small class="field-error" id="${id}-err"></small>
        </div>`);
    }

    modal.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <h2 id="modalTitle">${isEdit ? 'Edit' : 'New'} ${esc(rec.singular)}</h2>
        <div id="modalAlert" class="alert" role="status" aria-live="polite"></div>
        <form id="recForm" novalidate>
          ${fieldsHtml.join('')}
          <div class="modal-actions">
            <button class="btn btn-outline" type="button" data-close>Cancel</button>
            <button class="btn" type="submit" id="saveBtn">${isEdit ? 'Save changes' : 'Create ' + esc(rec.singular)}</button>
          </div>
        </form>
      </div>`;
    modal.classList.add('open');
    modal.hidden = false;

    const form = $('recForm');
    const firstField = form.querySelector('input, select');
    if (firstField) firstField.focus();

    modal.querySelector('[data-close]').addEventListener('click', closeModal);
    form.addEventListener('submit', (e) => submitForm(e, key, row));
  }

  // Validate inline, then save through crud.php. Failed saves keep the typed values.
  async function submitForm(e, key, row) {
    e.preventDefault();
    const rec = RECORDS[key];
    const form = $('recForm');
    const btn = $('saveBtn');
    let ok = true;
    let firstBad = null;
    rec.fields.forEach((f) => {
      const el = form.elements[f.name];
      const err = $('f_' + f.name + '-err');
      err.textContent = '';
      el.removeAttribute('aria-invalid');
      const v = String(el.value ?? '').trim();
      let msg = '';
      if (f.required && !v) msg = f.label + ' is required.';
      else if (f.type === 'number' && v !== '' && (isNaN(Number(v)) || Number(v) < (f.min ?? -Infinity))) msg = 'Enter a number of ' + (f.min ?? 0) + ' or more.';
      if (msg) {
        err.textContent = msg;
        el.setAttribute('aria-invalid', 'true');
        ok = false;
        if (!firstBad) firstBad = el;
      }
    });
    if (!ok) { firstBad.focus(); return; }

    const body = {};
    rec.fields.forEach((f) => {
      const v = form.elements[f.name].value.trim();
      body[f.name] = v === '' ? null : v;
    });
    if (row) body.id = row.id;

    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    const original = btn.textContent;
    btn.textContent = 'Saving...';
    try {
      const action = row ? 'update' : 'create';
      const res = await call(API('crud.php?table=' + rec.table + '&action=' + action), { method: 'POST', body });
      closeModal();
      toast(res.message || 'Saved.');
      lookupCache = {};
      renderRecords(key);
    } catch (err) {
      showModalAlert(err.message, 'error');
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      btn.textContent = original;
    }
  }

  function showModalAlert(message, type) {
    const el = $('modalAlert');
    if (!el) return;
    el.className = 'alert show alert-' + type;
    el.textContent = message;
  }

  // ---------- Delete with confirmation ----------
  function confirmDelete(key, id, trigger) {
    const rec = RECORDS[key];
    lastFocus = trigger;
    const modal = $('recModal');
    modal.innerHTML = `
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="delTitle" aria-describedby="delText">
        <h2 id="delTitle">Delete this ${esc(rec.singular)}?</h2>
        <p id="delText">This removes the ${esc(rec.singular)} from your records. This cannot be undone. Related data may also be affected.</p>
        <div id="modalAlert" class="alert" role="status" aria-live="polite"></div>
        <div class="modal-actions">
          <button class="btn btn-outline" type="button" data-close>Cancel</button>
          <button class="btn btn-danger" type="button" id="confirmDel">Delete</button>
        </div>
      </div>`;
    modal.classList.add('open');
    modal.hidden = false;
    modal.querySelector('[data-close]').focus();
    modal.querySelector('[data-close]').addEventListener('click', closeModal);
    $('confirmDel').addEventListener('click', async () => {
      const btn = $('confirmDel');
      btn.disabled = true;
      btn.textContent = 'Deleting...';
      try {
        const res = await call(API('crud.php?table=' + rec.table + '&action=delete'), { method: 'POST', body: { id } });
        closeModal();
        toast(res.message || 'Deleted.');
        lookupCache = {};
        renderRecords(key);
      } catch (err) {
        showModalAlert(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Delete';
      }
    });
  }

  // Close the dialog and return focus to the control that opened it.
  function closeModal() {
    const modal = $('recModal');
    modal.classList.remove('open');
    modal.hidden = true;
    modal.innerHTML = '';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  // Keep Tab inside the open dialog and close on Escape.
  document.addEventListener('keydown', (e) => {
    const modal = $('recModal');
    if (!modal || !modal.classList.contains('open')) return;
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key !== 'Tab') return;
    const focusable = modal.querySelectorAll('button, input, select, textarea, a[href]');
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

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

  // ---------- Inquiries and contact messages (manage.php, read only) ----------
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
          <button class="btn" type="submit" id="profileBtn">Save name</button>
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
          <button class="btn" type="submit" id="passBtn">Change password</button>
        </form>
      </div>`;

    $('profileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('pName').value.trim();
      $('pNameErr').textContent = '';
      if (!name) { $('pNameErr').textContent = 'Enter your name.'; return; }
      const btn = $('profileBtn');
      btn.disabled = true;
      try {
        const res = await call(API('auth/profile.php'), { method: 'POST', body: { name } });
        currentUser = res.user;
        $('topUser').textContent = currentUser.name;
        toast(res.message);
      } catch (err) { toast(err.message, 'error'); }
      finally { btn.disabled = false; }
    });

    $('passForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('newPassErr').textContent = '';
      if ($('newPass').value.length < 8) { $('newPassErr').textContent = 'Use at least 8 characters.'; return; }
      const btn = $('passBtn');
      btn.disabled = true;
      try {
        const res = await call(API('auth/profile.php'), {
          method: 'POST',
          body: { current_password: $('curPass').value, new_password: $('newPass').value },
        });
        toast(res.message);
        $('passForm').reset();
      } catch (err) { toast(err.message, 'error'); }
      finally { btn.disabled = false; }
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
  Object.keys(RECORDS).forEach((k) => { VIEWS[k] = () => renderRecords(k); });

  function route() {
    const view = (location.hash || '#overview').slice(1).split('?')[0];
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

  // Verify the session before showing anything. Guests go to login with a return URL.
  async function init() {
    try {
      const res = await fetch(API('auth/me.php'), { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        const back = (location.pathname.split('/').pop() || 'dashboard.html') + (location.hash || '#overview');
        location.replace('../login.html?next=app/' + encodeURIComponent(back).replace(/%23/g, '#'));
        return;
      }
      currentUser = data.user;
      CSRF = data.csrf || '';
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