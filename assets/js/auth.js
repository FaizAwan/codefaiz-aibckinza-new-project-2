// Login and signup forms (AJAX, no page reload).
document.addEventListener('DOMContentLoaded', async () => {
  await initSession();

  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const alertBox = document.getElementById('alert');
      const btn = loginForm.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        const data = await api(API('auth/login.php'), {
          method: 'POST',
          body: { email: loginForm.email.value, password: loginForm.password.value },
        });
        location.href = data.redirect;
      } catch (err) {
        showAlert(alertBox, err.message, 'error');
      } finally {
        btn.disabled = false;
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
        setTimeout(() => location.href = 'login.html', 1500);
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