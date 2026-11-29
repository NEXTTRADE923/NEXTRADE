
import { supabase } from './supabase.js';

const form = document.getElementById('registerForm');

const referralInput = document.getElementById('referralCode');

// Referral link se code automatically fill karo
const params = new URLSearchParams(window.location.search);
const urlReferral = params.get('ref');

if (urlReferral && referralInput) {
  referralInput.value = urlReferral.trim();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const full_name = document.getElementById('name').value.trim();
  const email = document.getElementById('email').value.trim();
  const mobile = document.getElementById('mobile').value.trim();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  // URL ya manually entered field se referral code
  const referred_code =
    referralInput?.value.trim().toUpperCase() || null;

  const button = form.querySelector('button');
  button.disabled = true;
  button.textContent = 'Creating account...';

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name,
          username,
          mobile,
          referred_code
        }
      }
    });

    if (error) throw error;

    if (data.session) {
      alert('Account created successfully!');
      window.location.href = 'dashboard.html';
    } else {
      alert('Account created! Please verify your Gmail, then login.');
      window.location.href = 'login.html';
    }

  } catch (error) {
    alert('Registration failed: ' + error.message);
  } finally {
    button.disabled = false;
    button.textContent = 'Create Account';
  }
});
