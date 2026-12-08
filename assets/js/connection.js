// Shows a friendly, visible message when the page cannot reach the PHP server.
// Also explains the most common mistake: opening the HTML file directly from disk.
(function () {
  const STATUS_ID = 'connectionStatus';

  function showStatus(message, detail) {
    let box = document.getElementById(STATUS_ID);
    if (!box) {
      box = document.createElement('div');
      box.id = STATUS_ID;
      box.className = 'connection-banner';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      const header = document.querySelector('.site-header') || document.body.firstElementChild;
      if (header && header.parentNode) {
        header.parentNode.insertBefore(box, header.nextSibling);
      } else {
        document.body.prepend(box);
      }
    }
    box.innerHTML = '';
    const title = document.createElement('strong');
    title.textContent = message;
    box.appendChild(title);
    if (detail) {
      const p = document.createElement('span');
      p.textContent = ' ' + detail;
      box.appendChild(p);
    }
    box.hidden = false;
  }

  function hideStatus() {
    const box = document.getElementById(STATUS_ID);
    if (box) box.hidden = true;
  }

  async function check() {
    // Opened from disk (file://): PHP cannot run, so explain exactly what to do.
    if (location.protocol === 'file:') {
      showStatus(
        'This page is not running on a server.',
        'Start PHP with "php -S localhost:8000" in the project folder, then open http://localhost:8000 in your browser. See README.md.'
      );
      return;
    }
    try {
      const res = await fetch('api/auth/me.php', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const type = res.headers.get('content-type') || '';
      if (!type.includes('application/json')) {
        showStatus(
          'The server did not return data.',
          'Check that PHP is running from the project root and that the page URL is correct.'
        );
        return;
      }
      hideStatus();
    } catch (_) {
      showStatus(
        'The server is not running.',
        'Start the server (XAMPP or "php -S localhost:8000"), then refresh this page.'
      );
    }
  }

  // Only check on pages that call the API. Static pages still load without it.
  if (document.querySelector('[data-needs-api]') || window.NEEDS_API) {
    document.addEventListener('DOMContentLoaded', check);
  }
  window.showConnectionStatus = showStatus;
  window.hideConnectionStatus = hideStatus;
})();