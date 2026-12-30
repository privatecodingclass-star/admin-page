(() => {
  const apiUrl = window.RELASIHUKUM_LOGIN_API_URL || 'https://script.google.com/macros/s/AKfycbzcxTYoZ4M_O5I2wfpZMoPpvGgEDCGJ_GQ7bgQyDemp1QfnEzBEb4TjT24VpXs7UlGw/exec';
  const sessionKey = 'relasihukum.admin.session';
  const form = document.querySelector('#admin-login-form');
  const usernameInput = document.querySelector('#admin-username');
  const passwordInput = document.querySelector('#admin-password');
  const errorBox = document.querySelector('#login-error');
  const submitButton = document.querySelector('#login-submit');
  const togglePassword = document.querySelector('#toggle-password');

  try {
    const session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
    if (session?.authenticated) window.location.replace('index.html');
  } catch (_) {
    sessionStorage.removeItem(sessionKey);
  }

  togglePassword?.addEventListener('click', () => {
    const showing = passwordInput.type === 'password';
    passwordInput.type = showing ? 'text' : 'password';
    togglePassword.textContent = showing ? 'Sembunyikan' : 'Lihat';
    togglePassword.setAttribute('aria-label', showing ? 'Sembunyikan password' : 'Tampilkan password');
    togglePassword.setAttribute('aria-pressed', String(showing));
    passwordInput.focus();
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.textContent = '';
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    if (!username || !password) {
      errorBox.textContent = 'Masukkan username dan password.';
      (!username ? usernameInput : passwordInput).focus();
      return;
    }

    submitButton.disabled = true;
    submitButton.classList.add('is-loading');
    submitButton.querySelector('span:first-child').textContent = 'Memeriksa...';
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'admin_login', username, password })
      });
      const result = await response.json();
      if (!result.ok || !result.data?.username) throw new Error(result.error || 'Login gagal. Coba lagi.');
      sessionStorage.setItem(sessionKey, JSON.stringify({
        authenticated: true,
        id: result.data.id || '',
        username: result.data.username,
        authenticatedAt: Date.now()
      }));
      window.location.replace('index.html');
    } catch (error) {
      errorBox.textContent = error instanceof TypeError
        ? 'Apps Script login belum dapat dihubungi. Pastikan login.gs sudah dideploy sebagai Web App yang dapat diakses.'
        : error.message || 'Login gagal. Periksa koneksi lalu coba lagi.';
      passwordInput.select();
    } finally {
      submitButton.disabled = false;
      submitButton.classList.remove('is-loading');
      submitButton.querySelector('span:first-child').textContent = 'Masuk';
    }
  });
})();
