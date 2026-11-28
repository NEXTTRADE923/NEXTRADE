
import { supabase } from './supabase.js';

const form = document.getElementById('loginForm');
const button = form.querySelector('button');

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;

  button.disabled = true;
  button.textContent = 'Logging in...';

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) throw error;

    if (!data.session) {
      throw new Error('Login session was not created. Please try again.');
    }

    window.location.href = 'dashboard.html';

  } catch (error) {
    alert('Login failed: ' + error.message);
    button.disabled = false;
    button.textContent = 'Login';
  }
});
