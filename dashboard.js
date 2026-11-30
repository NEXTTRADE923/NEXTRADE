import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentUser = null;

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

async function initDashboard() {
  try {
    const { data, error } = await supabase.auth.getSession();

    if (error) throw error;

    currentUser = data.session?.user;

    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    await Promise.all([
      loadCustomerData(),
      loadNotifications(),
      loadDemoWallet()
    ]);

  } catch (error) {
    console.error('Dashboard error:', error);
    setText('vip', 'Unable to load');
    setText('grabbingOrders', 'Unable to load');
    setText('completedOrders', 'Unable to load');
    setText('commission', 'Unable to load');
    setText('wallet', 'Unable to load');
  }
}

async function loadCustomerData() {
  const { data, error } = await supabase
    .from('profiles')
    .select(`
      vip_level,
      assigned_orders,
      completed_orders
    `)
    .eq('id', currentUser.id)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    setText('vip', 'Not assigned');
    setText('grabbingOrders', '0');
    setText('completedOrders', '0');
    setText('commission', '$0.00');
    return;
  }

  const vip = data.vip_level ?? 1;
  const assigned = Number(data.assigned_orders || 0);
  const completed = Number(data.completed_orders || 0);

  setText(
    'vip',
    String(vip).toUpperCase().startsWith('VIP')
      ? vip
      : 'VIP ' + vip
  );

  setText('grabbingOrders', assigned);
  setText('completedOrders', completed);

  // Demo-only display; no cash or payout.
  setText('commission', '$0.00');
}

async function loadNotifications() {
  const container = $('notifications');
  if (!container) return;

  const { data, error } = await supabase
    .from('notifications')
    .select('title, message, created_at')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) throw error;

  if (!data || data.length === 0) {
    container.textContent = 'No notifications yet.';
    return;
  }

  container.replaceChildren();

  data.forEach(item => {
    const box = document.createElement('div');
    box.className = 'card';

    const title = document.createElement('strong');
    title.textContent = item.title || 'Notification';

    const message = document.createElement('p');
    message.textContent = item.message || '';

    box.append(title, message);
    container.appendChild(box);
  });
}

async function loadDemoWallet() {
  const { data, error } = await supabase
    .from('demo_wallets')
    .select('balance')
    .eq('user_id', currentUser.id)
    .maybeSingle();

  if (error) throw error;

  const balance = Number(data?.balance || 0);
  setText('wallet', '$' + balance.toFixed(2) + ' (Demo)');
}

async function logout() {
  const { error } = await supabase.auth.signOut();

  if (error) {
    alert('Logout failed: ' + error.message);
    return;
  }

  window.location.href = 'login.html';
}

$('logout')?.addEventListener('click', logout);

initDashboard();

