
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let customers = [];
let selectedCustomer = null;

function setText(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function showSection(id) {
  document.querySelectorAll('main section').forEach(section => {
    section.classList.add('hidden');
  });

  $(id)?.classList.remove('hidden');
}

function customerName(customer) {
  return customer?.full_name ||
    customer?.username ||
    'Customer';
}

async function verifyAdmin() {
  setText('adminStatus', 'Checking admin access...');

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;

    if (!data.session) {
      location.href = 'admin-login.html';
      return false;
    }

    const { data: admin, error: adminError } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', data.session.user.id)
      .maybeSingle();

    if (adminError) throw adminError;

    if (!admin) {
      setText('adminStatus', 'Admin account not authorized');
      return false;
    }

    setText('adminStatus', 'Admin access verified');
    return true;

  } catch (error) {
    setText('adminStatus', 'Admin error: ' + error.message);
    return false;
  }
}

async function loadCustomers() {
  const list = $('customerList');
  if (!list) return;

  list.textContent = 'Loading customers...';

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id,
        full_name,
        username,
        email,
        mobile,
        referral_code,
        referred_by,
        orders_paused
      `)
      .order('full_name');

    if (error) throw error;

    customers = data || [];

    showCustomers(customers);
    fillCustomerSelect();
    showReferrals();

    setText(
      'dashboardSummary',
      'Total customers: ' + customers.length
    );

  } catch (error) {
    list.textContent = 'Customer error: ' + error.message;
  }
}

function showCustomers(list) {
  const box = $('customerList');
  if (!box) return;

  box.innerHTML = '';

  if (!list.length) {
    box.textContent = 'No customers found.';
    return;
  }

  list.forEach(customer => {
    const item = document.createElement('div');
    item.className = 'item';

    const name = document.createElement('h3');
    name.textContent = customerName(customer);

    const username = document.createElement('p');
    username.textContent =
      'Username: ' + (customer.username || '-');

    const email = document.createElement('p');
    email.textContent =
      'Email: ' + (customer.email || '-');

    const status = document.createElement('p');
    status.textContent = customer.orders_paused
      ? 'Orders: Paused'
      : 'Orders: Active';

    const open = document.createElement('button');
    open.textContent = 'Open Customer';
    open.addEventListener('click', () => openCustomer(customer));

    item.append(name, username, email, status, open);
    box.appendChild(item);
  });
}

function fillCustomerSelect() {
  const select = $('notifyCustomer');
  if (!select) return;

  select.innerHTML = '<option value="">Select customer</option>';

  customers.forEach(customer => {
    const option = document.createElement('option');
    option.value = customer.id;
    option.textContent =
      customerName(customer) +
      ' (' + (customer.username || customer.email || 'Account') + ')';

    select.appendChild(option);
  });
}

async function openCustomer(customer) {
  selectedCustomer = customer;

  showSection('customerDetails');

  const box = $('selectedCustomer');

  if (box) {
    box.innerHTML = '';

    const fields = [
      ['Name', customer.full_name],
      ['Username', customer.username],
      ['Email', customer.email],
      ['Mobile', customer.mobile],
      ['Referral Code', customer.referral_code],
      ['Referred By', customer.referred_by],
      ['Account ID', customer.id]
    ];

    fields.forEach(([label, value]) => {
      const p = document.createElement('p');
      p.textContent = label + ': ' + (value || '-');
      box.appendChild(p);
    });
  }

  showOrderPauseStatus();
  await loadCustomerOrders(customer.id);
}

function showOrderPauseStatus() {
  if (!selectedCustomer) return;

  const paused = selectedCustomer.orders_paused === true;

  setText(
    'customerOrderStatus',
    paused ? 'Orders are currently PAUSED' : 'Orders are currently ACTIVE'
  );

  const pauseButton = $('pauseOrders');
  const resumeButton = $('resumeOrders');

  if (pauseButton) pauseButton.disabled = paused;
  if (resumeButton) resumeButton.disabled = !paused;
}

async function setOrdersPaused(paused) {
  if (!selectedCustomer) {
    setText('customerOrderStatus', 'Select a customer first.');
    return;
  }

  const pauseButton = $('pauseOrders');
  const resumeButton = $('resumeOrders');

  if (pauseButton) pauseButton.disabled = true;
  if (resumeButton) resumeButton.disabled = true;

  setText('customerOrderStatus', 'Saving order status...');

  try {
    const { data, error } = await supabase
      .from('profiles')
      .update({ orders_paused: paused })
      .eq('id', selectedCustomer.id)
      .select('id, orders_paused')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      throw new Error('No customer updated. Check admin permissions.');
    }

    selectedCustomer.orders_paused = data.orders_paused;

    customers = customers.map(customer =>
      customer.id === selectedCustomer.id
        ? { ...customer, orders_paused: data.orders_paused }
        : customer
    );

    showOrderPauseStatus();

    setText(
      'customerOrderStatus',
      paused
        ? 'Orders successfully paused for ' + customerName(selectedCustomer)
        : 'Orders successfully resumed for ' + customerName(selectedCustomer)
    );

    showCustomers(customers);

  } catch (error) {
    setText('customerOrderStatus', 'Update error: ' + error.message);

    if (pauseButton) pauseButton.disabled = false;
    if (resumeButton) resumeButton.disabled = false;
  }
}

$('pauseOrders')?.addEventListener('click', () => {
  setOrdersPaused(true);
});

$('resumeOrders')?.addEventListener('click', () => {
  setOrdersPaused(false);
});

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  if (!box) return;

  box.textContent = 'Loading orders...';

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('id, order_status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.innerHTML = '';

    if (!data || data.length === 0) {
      box.textContent = 'No orders found.';
      setText('customerOrderStatus',
        selectedCustomer?.orders_paused
          ? 'Orders are PAUSED. No orders found.'
          : 'Orders are ACTIVE. No orders found.'
      );
      return;
    }

    data.forEach(order => {
      const item = document.createElement('div');
      item.className = 'item';

      item.textContent =
        'Order #' + order.id +
        ' | Status: ' + (order.order_status || 'Not set');

      box.appendChild(item);
    });

    showOrderPauseStatus();

  } catch (error) {
    box.textContent = 'Order error: ' + error.message;
  }
}

async function loadOrders() {
  const box = $('orderList');
  if (!box) return;

  box.textContent = 'Loading orders...';

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('id, user_id, order_status, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.innerHTML = '';

    if (!data || data.length === 0) {
      box.textContent = 'No orders found.';
      return;
    }

    data.forEach(order => {
      const item = document.createElement('div');
      item.className = 'item';

      item.textContent =
        'Order #' + order.id +
        ' | Customer ID: ' + order.user_id +
        ' | Status: ' + (order.order_status || '-');

      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = 'Orders error: ' + error.message;
  }
}

function showReferrals() {
  const box = $('referralList');
  if (!box) return;

  box.innerHTML = '';

  const referred = customers.filter(customer => customer.referred_by);

  if (!referred.length) {
    box.textContent = 'No referred accounts found.';
    return;
  }

  referred.forEach(customer => {
    const item = document.createElement('div');
    item.className = 'item';

    item.textContent =
      customerName(customer) +
      ' | Referred by: ' + customer.referred_by;

    box.appendChild(item);
  });
}

async function sendNotice(userId, title, message, statusId) {
  if (!userId || !title || !message) {
    setText(statusId, 'Please complete all fields.');
    return;
  }

  const recipient = customers.find(c => c.id === userId);

  setText(
    statusId,
    'Sending to: ' + customerName(recipient)
  );

  try {
    const { error } = await supabase
      .from('notifications')
      .insert({
        user_id: userId,
        title,
        message
      });

    if (error) throw error;

    setText(
      statusId,
      'Notification sent successfully to ' +
      customerName(recipient) +
      ' (' + (recipient?.username || recipient?.email || 'Customer') + ')'
    );

  } catch (error) {
    setText(statusId, 'Notification error: ' + error.message);
  }
}

$('sendNotification')?.addEventListener('click', async () => {
  await sendNotice(
    $('notifyCustomer')?.value,
    $('notificationTitle')?.value.trim(),
    $('notificationText')?.value.trim(),
    'notificationStatus'
  );
});

$('sendCustomerNotice')?.addEventListener('click', async () => {
  if (!selectedCustomer) {
    setText('customerNoticeStatus', 'Select a customer first.');
    return;
  }

  await sendNotice(
    selectedCustomer.id,
    $('customerNoticeTitle')?.value.trim(),
    $('customerNoticeMessage')?.value.trim(),
    'customerNoticeStatus'
  );
});

$('customerSearch')?.addEventListener('input', event => {
  const term = event.target.value.toLowerCase().trim();

  const filtered = customers.filter(customer =>
    (customer.full_name || '').toLowerCase().includes(term) ||
    (customer.username || '').toLowerCase().includes(term) ||
    (customer.email || '').toLowerCase().includes(term)
  );

  showCustomers(filtered);
});

$('backCustomers')?.addEventListener('click', () => {
  selectedCustomer = null;
  showSection('customers');
});

document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => {
    showSection(button.dataset.section);
  });
});

$('logoutButton')?.addEventListener('click', async () => {
  const { error } = await supabase.auth.signOut();

  if (error) {
    setText('adminStatus', 'Logout error: ' + error.message);
    return;
  }

  location.href = 'admin-login.html';
});

async function startAdminPanel() {
  const allowed = await verifyAdmin();

  if (!allowed) return;

  await loadCustomers();
  await loadOrders();
}

startAdminPanel();
        
