const form = document.querySelector('#login');
const error = document.querySelector('#error');
const button = form.querySelector('button');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  button.disabled = true;
  const data = new FormData(form);
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        username: data.get('username'),
        password: data.get('password'),
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      error.textContent = body.error || 'Sign-in failed.';
      button.disabled = false;
      return;
    }
    location.href = '/dashboard';
  } catch {
    error.textContent = 'Sign-in didn’t reach the server.';
    button.disabled = false;
  }
});
