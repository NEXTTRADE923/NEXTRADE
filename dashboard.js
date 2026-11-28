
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
});async function loadNotifications() {
  const box = document.getElementById('notifications');

  try {
    const { data: sessionData } =
      await supabase.auth.getSession();

    const user = sessionData.session?.user;

    if (!user) {
      box.textContent = 'Please login to view notifications.';
      return;
    }

    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, is_read')
      .eq('user_id', user.id);

    if (error) throw error;

    box.innerHTML = '';

    if (!data || data.length === 0) {
      box.textContent = 'No new notifications.';
      return;
    }

    data.forEach(item => {
      const card = document.createElement('div');
      card.className = 'card';

      const heading = document.createElement('h3');
      heading.textContent = item.title;

      const message = document.createElement('p');
      message.textContent = item.message;

      card.appendChild(heading);
      card.appendChild(message);

      box.appendChild(card);
    });

  } catch (error) {
    box.textContent = 'Unable to load notifications.';
    console.error(error);
  }
}

loadNotifications();

loadDashboard();
