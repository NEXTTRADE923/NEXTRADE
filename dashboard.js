
import { supabase } from './supabase.js';

const wallet = document.getElementById('wallet');
const orders = document.getElementById('orders');
const vip = document.getElementById('vip');

async function loadDashboard() {
  try {
    wallet.textContent = 'Checking...';
    orders.textContent = 'Checking...';
    vip.textContent = 'Checking...';

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    const session = sessionData.session;

    if (!session) {
      window.location.href = 'login.html';
      return;
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (error) throw error;

    if (!profile) {
      wallet.textContent = 'Profile not found';
      orders.textContent = 'Profile not found';
      vip.textContent = 'Profile not found';
      return;
    }

    wallet.textContent = 'Demo wallet';
    orders.textContent = '0';
    vip.textContent = 'VIP 1';

  } catch (error) {
    wallet.textContent = 'Unable to load';
    orders.textContent = 'Unable to load';
    vip.textContent = 'Unable to load';

    console.error('Dashboard error:', error);
  }
}

document.getElementById('logout').addEventListener('click', async () => {
  await supabase.auth.signOut();
  window.location.href = 'login.html';
});

loadDashboard();
