// Renders a module detail page from module-data.js and handles the FAQ accordion.
(function () {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const params = new URLSearchParams(location.search);
  const slug = params.get('module');
  const mod = (window.MODULES || []).find((m) => m.slug === slug);
  const root = document.getElementById('moduleRoot');

  if (!mod) {
    document.title = 'Module not found - AL SHIFA HOSPITAL';
    root.innerHTML = `
      <section class="section"><div class="container">
        <div class="card" style="text-align:center">
          <h1>Module not found</h1>
          <p>The module you are looking for does not exist.</p>
          <a class="btn" href="features.html">Back to features</a>
        </div>
      </div></section>`;
    return;
  }

  document.title = `${mod.name} - AL SHIFA HOSPITAL`;
  const desc = document.querySelector('meta[name="description"]');
  if (desc) desc.setAttribute('content', mod.tagline);

  const related = mod.related
    .map((s) => (window.MODULES || []).find((m) => m.slug === s))
    .filter(Boolean);

  root.innerHTML = `
    <section class="hero detail-hero">
      <div class="container grid grid-2 module-hero">
        <div>
          <p class="eyebrow">Hospital module</p>
          <h1>${esc(mod.name)}</h1>
          <p>${esc(mod.tagline)}</p>
          <div class="hero-actions">
            <a href="${esc(mod.cta.href)}" class="btn btn-accent">${esc(mod.cta.label)}</a>
            <a href="services.html" class="btn btn-outline">View services</a>
          </div>
        </div>
        <img class="module-hero-img" src="${esc(mod.image)}" alt="${esc(mod.imageAlt)}" width="1200" height="800">
      </div>
    </section>

    <nav class="container breadcrumb" aria-label="Breadcrumb">
      <a href="index.html">Home</a> / <a href="features.html">Features</a> / <span>${esc(mod.shortName)}</span>
    </nav>

    <section class="section">
      <div class="container">
        <div class="card">
          <h2>Overview</h2>
          <p>${esc(mod.overview)}</p>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Key features</h2><p>What your team gets.</p></div>
        <div class="grid grid-3">
          ${mod.features.map((f) => `
            <div class="card benefit-card">
              <span class="icon" aria-hidden="true">&#10003;</span>
              <h3>${esc(f.title)}</h3>
              <p>${esc(f.text)}</p>
            </div>`).join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>How it works</h2><p>Simple steps from start to finish.</p></div>
        <ol class="steps">
          ${mod.steps.map((s, idx) => `
            <li class="card step">
              <span class="step-num" aria-hidden="true">${idx + 1}</span>
              <div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>
            </li>`).join('')}
        </ol>
      </div>
    </section>

    <section class="section">
      <div class="container grid grid-2">
        <div class="card">
          <h2>Who uses it</h2>
          <ul class="check-list">
            ${mod.roles.map((r) => `<li><strong>${esc(r.label)}:</strong> ${esc(r.text)}</li>`).join('')}
          </ul>
        </div>
        <div class="card">
          <h2>Security and trust</h2>
          <ul class="check-list">
            ${mod.trust.map((t) => `<li>${esc(t)}</li>`).join('')}
          </ul>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Frequently asked questions</h2></div>
        <div class="accordion">
          ${mod.faqs.map((f, idx) => `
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

    ${related.length ? `
    <section class="section">
      <div class="container">
        <div class="section-title"><h2>Related modules</h2></div>
        <div class="grid grid-3">
          ${related.map((r) => `
            <a class="card related-card" href="module-detail.html?module=${esc(r.slug)}">
              <h3>${esc(r.name)}</h3>
              <p>${esc(r.tagline)}</p>
            </a>`).join('')}
        </div>
      </div>
    </section>` : ''}

    <section class="cta-band">
      <div class="container">
        <h2>Ready to run ${esc(mod.shortName)} in your hospital?</h2>
        <a href="${esc(mod.cta.href)}" class="btn btn-accent">${esc(mod.cta.label)}</a>
      </div>
    </section>`;

  // FAQ accordion (native buttons, keyboard accessible)
  root.querySelectorAll('.accordion-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      document.getElementById(btn.getAttribute('aria-controls')).hidden = open;
      btn.querySelector('span').textContent = open ? '+' : '-';
    });
  });
})();