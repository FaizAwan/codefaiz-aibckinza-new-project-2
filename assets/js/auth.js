// Login, signup and contact forms (AJAX, no page reload).
// Credentials are never read from the URL. Any ?email= or ?password= is ignored and removed.
(function cleanLoginUrl() {
  if (location.search && document.getElementById('loginForm')) {
    history.replaceState(null, '', location.pathname);
  }
})();

// Single destination for every role after login (relative to login.html at the project root).
const DASHBOARD_URL = 'app/dashboard.html';

// Return URL support: dashboard sends guests to login.html?next=app/dashboard.html#wards-beds.
// Only same-site relative paths are accepted, so this cannot be used as an open redirect.
function safeNextUrl() {
  const next = new URLSearchParams(location.search).get('next') || '';
  if (!/^[a-zA-Z0-9_\-\/]+\.html(#[a-zA-Z0-9_\-]*)?$/.test(next)) return null;
  if (next.startsWith('/') || next.includes('..')) return null;
  return next;
}

document.addEventListener('DOMContentLoaded', async () => {
  const user = await initSession();

  // Already signed in? Skip the form and go straight to the requested page or dashboard.
  const onLoginPage = !!document.getElementById('loginForm');
  if (user && onLoginPage) {
    location.replace(safeNextUrl() || DASHBOARD_URL);
    return;
  }

  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    const emailInput = document.getElementById('email');
    const passInput = document.getElementById('password');
    const emailErr = document.getElementById('email-err');
    const passErr = document.getElementById('password-err');
    const alertBox = document.getElementById('alert');
    const btn = loginForm.querySelector('button[type=submit]');
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (btn.disabled) return; // prevent double submission

      emailErr.textContent = '';
      passErr.textContent = '';
      let ok = true;
      if (!EMAIL_RE.test(emailInput.value.trim())) {
        emailErr.textContent = 'Enter a valid email address.';
        ok = false;
      }
      if (!passInput.value) {
        passErr.textContent = 'Enter your password.';
        ok = false;
      }
      if (!ok) {
        (emailErr.textContent ? emailInput : passInput).focus();
        return;
      }

      const original = btn.textContent;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.textContent = 'Signing in...';
      try {
        const data = await api(API('auth/login.php'), {
          method: 'POST',
          body: { email: emailInput.value.trim(), password: passInput.value },
        });
        showAlert(alertBox, 'Login successful. Opening your dashboard...', 'success');
        // Return to the page the user asked for, otherwise the server's redirect.
        location.href = safeNextUrl() || data.redirect || DASHBOARD_URL;
      } catch (err) {
        showAlert(alertBox, err.message, 'error');
        passInput.value = '';
        passInput.focus();
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
        btn.textContent = original;
      }
    });
  }

  const signupForm = document.getElementById('signupForm');
  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('alert');
      const btn = signupForm.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        const f = signupForm;
        const data = await api(API('auth/signup.php'), {
          method: 'POST',
          body: {
            hospital_name: f.hospital_name.value,
            owner_name: f.owner_name.value,
            email: f.email.value,
            password: f.password.value,
          },
        });
        showAlert(alertBox, data.message, 'success');
        signupForm.reset();
        // Log the new admin straight in, then send them to the dashboard.
        try {
          const login = await api(API('auth/login.php'), {
            method: 'POST',
            body: { email: f.email.value, password: f.password.value },
          });
          setTimeout(() => location.href = login.redirect || DASHBOARD_URL, 900);
        } catch (_) {
          setTimeout(() => location.href = 'login.html', 1500);
        }
      } catch (err) {
        showAlert(alertBox, err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Public contact form (saved to database)
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('alert');
      try {
        const data = await api(API('public/contact.php'), {
          method: 'POST',
          body: {
            name: contactForm.name.value,
            email: contactForm.email.value,
            message: contactForm.message.value,
          },
        });
        showAlert(alertBox, data.message, 'success');
        contactForm.reset();
      } catch (err) {
        showAlert(alertBox, err.message, 'error');
      }
    });
  }
});