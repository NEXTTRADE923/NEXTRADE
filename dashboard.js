
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentUser = null;

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

async function getCurrentUser() {
  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;

  currentUser = data.session?.user;

  if (!currentUser) {
    window.location.href = 'login.html';
    return null;
  }

  return currentUser;
}

async function loadDashboard() {
  try {
    setText('wallet', 'Loading...');
    setText('orders', 'Loading...');
    setText('vip', 'Loading...');
    setText('completedOrders', 'Loading...');
    setText('remainingOrders', 'Loading...');

    const user = await getCurrentUser();
    if (!user) return;

    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .select(
          'vip_level, assigned_orders, completed_orders'
        )
        .eq('id', user.id)
        .maybeSingle();

    if (profileError) throw profileError;
    if (!profile) throw new Error('Profile not found');

    const { data: walletData, error: walletError } =
      await supabase
        .from('demo_wallets')
        .select('balance')
        .eq('user_id', user.id)
        .maybeSingle();

    if (walletError) throw walletError;

    const balance = Number(walletData?.balance || 0);
    const assigned = Number(profile.assigned_orders || 0);
    const completed = Number(profile.completed_orders || 0);
    const remaining = Math.max(assigned - completed, 0);

    setText(
      'wallet',
      '$' + balance.toFixed(2)
    );

    setText('orders', assigned);
    setText('vip', 'VIP ' + (profile.vip_level || 1));
    setText('completedOrders', completed);
    setText('remainingOrders', remaining);

  } catch (error) {
    console.error('Dashboard error:', error);

    setText('wallet', 'Unable to load');
    setText('orders', 'Unable to load');
    setText('vip', 'Unable to load');
    setText('completedOrders', 'Unable to load');
    setText('remainingOrders', 'Unable to load');
  }
}

async function loadNotifications() {
  const box = $('notifications');
  if (!box) return;

  try {
    const user = await getCurrentUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('notifications')
      .select('id, title, message, is_read, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.replaceChildren();

    if (!data || data.length === 0) {
      box.textContent = 'No notifications yet.';
      return;
    }

    data.forEach(item => {
      const card = document.createElement('div');
      card.className = 'card';

      const heading = document.createElement('h3');
      heading.textContent = item.title || 'Notification';

      const message = document.createElement('p');
      message.textContent = item.message || '';

      card.append(heading, message);
      box.appendChild(card);
    });

  } catch (error) {
    box.textContent = 'Unable to load notifications.';
    console.error('Notifications error:', error);
  }
}

async function loadSupportMessages() {
  const box = $('mySupportMessages');
  if (!box) return;

  try {
    const user = await getCurrentUser();
    if (!user) return;

    const { data, error } = await supabase
      .from('support_messages')
      .select('id, message, admin_reply, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.replaceChildren();

    if (!data || data.length === 0) {
      box.textContent = 'No messages yet.';
      return;
    }

    data.forEach(item => {
      const card = document.createElement('div');
      card.className = 'card';

      const message = document.createElement('p');
      message.textContent = 'You: ' + item.message;

      const reply = document.createElement('p');
      reply.textContent =
        'Admin Reply: ' +
        (item.admin_reply || 'Waiting for reply');

      const status = document.createElement('p');
      status.textContent = 'Status: ' + item.status;

      card.append(message, reply, status);
      box.appendChild(card);
    });

  } catch (error) {
    box.textContent = 'Unable to load support messages.';
    console.error('Support error:', error);
  }
}

const supportButton = $('sendSupportMessage');

if (supportButton) {
  supportButton.addEventListener('click', async () => {
    const input = $('supportMessage');
    const status = $('supportStatus');

    const message = input?.value.trim();

    if (!message) {
      setText('supportStatus', 'Please write a message.');
      return;
    }

    supportButton.disabled = true;
    setText('supportStatus', 'Sending...');

    try {
      const user = await getCurrentUser();
      if (!user) return;

      const { error } = await supabase
        .from('support_messages')
        .insert({
          user_id: user.id,
          message: message
        });

      if (error) throw error;

      input.value = '';
      setText('supportStatus', 'Message sent successfully.');

      await loadSupportMessages();

    } catch (error) {
      setText('supportStatus', error.message);
    } finally {
      supportButton.disabled = false;
    }
  });
}

const logoutButton = $('logout');

if (logoutButton) {
  logoutButton.addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    window.location.href = 'login.html';
  });
}

loadDashboard();
loadNotifications();
loadSupportMessages();
