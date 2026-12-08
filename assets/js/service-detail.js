// Renders a service detail page from services-data.js and handles the FAQ and inquiry form.
(function () {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const params = new URLSearchParams(location.search);
  const slug = params.get('service');
  const service = (window.SERVICES || []).find((s) => s.slug === slug);
  const root = document.getElementById('serviceRoot');

  if (!service) {
    document.title = 'Service not found - AL SHIFA HOSPITAL';
    root.innerHTML = `
      <section class="section"><div class="container">
        <div class="card" style="text-align:center">
          <h1>Service not found</h1>
          <p>The service you are looking for does not exist.</p>
          <a class="btn" href="services.html">Back to all services</a>
        </div>
      </div></section>`;
    return;
  }

  document.title = `${service.name} - AL SHIFA HOSPITAL`;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', service.tagline);

  const related = service.related
    .map((slug) => (window.SERVICES || []).find((s) => s.slug === slug))
    .filter(Boolean);

  root.innerHTML = `
    <section class="hero detail-hero">
      <div class="container">
        <p class="eyebrow">${esc(service.category)}</p>
        <h1>${esc(service.name)}</h1>
        <p>${esc(service.tagline)}</p>
        <div class="hero-actions">
          <a href="#inquiry" class="btn btn-accent">Request this service</a>
          <a href="contact.html" class="btn btn-outline">Talk to us</a>
        </div>
      </div>
    </section>

    <nav class="container breadcrumb" aria-label="Breadcrumb">
      <a href="index.html">Home</a> / <a href="services.html">Services</a> / <span>${esc(service.name)}</span>
    </nav>

    <section class="section">
      <div class="container grid grid-2">
        <div class="card">
          <h2>Overview</h2>
          <p>${esc(service.overview)}</p>
          <p><strong>Best for:</strong> ${esc(service.audience)}</p>
        </div>
        <div class="card">
          <h2>What's included</h2>
          <ul class="check-list">
            ${service.included.map((i) => `<li>${esc(i)}</li>`).join('')}
          </ul>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Benefits</h2><p>What your hospital gains.</p></div>
        <div class="grid grid-3">
          ${service.benefits.map((b) => `
            <div class="card benefit-card">
              <span class="icon" aria-hidden="true">&#10003;</span>
              <h3>${esc(b.title)}</h3>
              <p>${esc(b.text)}</p>
            </div>`).join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>How it works</h2><p>Simple steps from start to finish.</p></div>
        <ol class="steps">
          ${service.process.map((p, idx) => `
            <li class="card step">
              <span class="step-num" aria-hidden="true">${idx + 1}</span>
              <div><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>
            </li>`).join('')}
        </ol>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Pricing</h2></div>
        <div class="card pricing-card">
          <p>${esc(service.pricing)}</p>
          <a href="signup.html" class="btn">Start 30-day free trial</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Frequently asked questions</h2></div>
        <div class="accordion">
          ${service.faqs.map((f, idx) => `
            <div class="accordion-item">
              <button class="accordion-btn" aria-expanded="false" aria-controls="faq-${idx}" id="faq-btn-${idx}">
                ${esc(f.q)}<span aria-hidden="true">+</span>
              </button>
              <div class="accordion-panel" id="faq-${idx}" role="region" aria-labelledby="faq-btn-${idx}" hidden>
                <p>${esc(f.a)}</p>
              </div>
            </div>`).join('')}
        </div>
      </div>
    </section>

    <section class="section" id="inquiry">
      <div class="container">
        <div class="card form-card-wide">
          <h2>Request ${esc(service.name)}</h2>
          <p>Tell us a little about your hospital and we will reply soon.</p>
          <div id="alert" class="alert" role="status"></div>
          <form id="inquiryForm" novalidate>
            <input type="hidden" name="service_slug" value="${esc(service.slug)}">
            <input type="text" name="website" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
            <div class="form-row">
              <div class="field"><label for="iname">Your name</label><input id="iname" name="name" required maxlength="120"><small class="field-error" id="iname-err"></small></div>
              <div class="field"><label for="iemail">Email</label><input id="iemail" name="email" type="email" required maxlength="190"><small class="field-error" id="iemail-err"></small></div>
            </div>
            <div class="form-row">
              <div class="field"><label for="iphone">Phone (optional)</label><input id="iphone" name="phone" maxlength="40"></div>
              <div class="field"><label for="icompany">Hospital or company (optional)</label><input id="icompany" name="company" maxlength="190"></div>
            </div>
            <div class="field"><label for="imessage">Message</label><textarea id="imessage" name="message" required maxlength="2000"></textarea><small class="field-error" id="imessage-err"></small></div>
            <label class="consent"><input type="checkbox" name="consent" required> I agree to be contacted about this service.</label>
            <small class="field-error" id="consent-err"></small>
            <button class="btn btn-block" type="submit">Send request</button>
          </form>
        </div>
      </div>
    </section>

    ${related.length ? `
    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Related services</h2></div>
        <div class="grid grid-3">
          ${related.map((r) => `
            <a class="card related-card" href="service-detail.html?service=${esc(r.slug)}">
              <h3>${esc(r.name)}</h3>
              <p>${esc(r.tagline)}</p>
            </a>`).join('')}
        </div>
      </div>
    </section>` : ''}

    <section class="cta-band">
      <div class="container">
        <h2>Ready to run ${esc(service.name)} in your hospital?</h2>
        <a href="contact.html" class="btn btn-accent">Contact our team</a>
      </div>
    </section>`;

  // FAQ accordion (keyboard accessible via native buttons)
  root.querySelectorAll('.accordion-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      document.getElementById(btn.getAttribute('aria-controls')).hidden = open;
      btn.querySelector('span').textContent = open ? '+' : '-';
    });
  });

  // Inquiry form: client validation, then POST to the API
  const form = document.getElementById('inquiryForm');
  const alertBox = document.getElementById('alert');
  const showErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg || ''; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    ['iname', 'iemail', 'imessage', 'consent'].forEach((k) => showErr(k + '-err', ''));
    const f = form;
    let ok = true;
    if (!f.name.value.trim()) { showErr('iname-err', 'Please enter your name.'); ok = false; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) { showErr('iemail-err', 'Enter a valid email.'); ok = false; }
    if (f.message.value.trim().length < 10) { showErr('imessage-err', 'Message should be at least 10 characters.'); ok = false; }
    if (!f.consent.checked) { showErr('consent-err', 'Please give consent to continue.'); ok = false; }
    if (!ok) return;

    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Sending...';
    try {
      const res = await fetch('api/public/service_inquiry.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          service_slug: f.service_slug.value,
          name: f.name.value,
          email: f.email.value,
          phone: f.phone.value,
          company: f.company.value,
          message: f.message.value,
          website: f.website.value,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error(data.error || 'Could not send your request. Please try again.');
      alertBox.className = 'alert show alert-success';
      alertBox.textContent = data.message || 'Thank you! We will contact you soon.';
      f.reset();
    } catch (err) {
      alertBox.className = 'alert show alert-error';
      alertBox.textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send request';
    }
  });
})();