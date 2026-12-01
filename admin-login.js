import { supabase } from './supabase.js';

const form = document.getElementById('adminLoginForm');
const status = document.getElementById('status');
const button = form?.querySelector('button[type="submit"]');

function setStatus(message) {
  if (status) status.textContent = message;
}

function withTimeout(promise, label, ms = 15000) {
  let timer;

  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(label + ' timed out. Check internet and Supabase.'));
    }, ms);
  });

  return Promise.race([promise, timeout])
    .finally(() => clearTimeout(timer));
}

if (!form || !status) {
  console.error('Admin login HTML elements not found.');
} else {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('email')?.value.trim();
    const password = document.getElementById('password')?.value;

    if (!email || !password) {
      setStatus('Please enter email and password.');
      return;
    }

    if (button) button.disabled = true;

    try {
      setStatus('Signing in...');

      const { data, error } = await withTimeout(
        supabase.auth.signInWithPassword({
          email,
          password
        }),
        'Login request'
      );

      if (error) throw error;

      if (!data?.user?.id) {
        throw new Error('User login was not completed.');
      }

      setStatus('Checking admin permissions...');

      const { data: admin, error: adminError } = await withTimeout(
        supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', data.user.id)
          .maybeSingle(),
        'Admin verification'
      );

      if (adminError) throw adminError;

      if (!admin) {
        await supabase.auth.signOut();
        throw new Error('This account is not authorized as admin.');
      }

      setStatus('Admin verified. Opening panel...');

      window.location.replace('admin.html');

    } catch (error) {
      console.error('Admin login error:', error);

      setStatus('Login failed: ' + (error.message || 'Unknown error'));

      if (button) button.disabled = false;
    }
  });
                        }
