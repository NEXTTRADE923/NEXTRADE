
import { supabase } from './supabase.js';

const adminStatus = document.getElementById('adminStatus');
const customerList = document.getElementById('customerList');
const orderList = document.getElementById('orderList');
const referralList = document.getElementById('referralList');

const notifyCustomer = document.getElementById('notifyCustomer');
const notificationTitle = document.getElementById('notificationTitle');
const notificationText = document.getElementById('notificationText');
const notificationStatus = document.getElementById('notificationStatus');
const sendNotification = document.getElementById('sendNotification');

let customers = [];

async function verifyAdmin() {
  const { data, error } = await supabase.auth.getSession();

  if (error || !data.session) {
    window.location.href = 'admin-login.html';
    return false;
  }

  const { data: admin, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', data.session.user.id)
    .maybeSingle();

  if (adminError || !admin) {
    await supabase.auth.signOut();
    window.location.href = 'admin-login.html';
    return false;
  }

  adminStatus.textContent = 'Admin access verified';
  return true;
}

async function loadCustomers() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, username, email, mobile, referral_code, referred_by')
    .order('full_name');

  if (error) {
    customerList.textContent = 'Customers load error: ' + error.message;
    notifyCustomer.innerHTML = '<option value="">Unable to load</option>';
    return;
  }

  customers = data || [];
  showCustomers(customers);

  notifyCustomer.innerHTML = '<option value="">Select customer</option>';

  customers.forEach(customer => {
    const option = document.createElement('option');
    option.value = customer.id;
    option.textContent = customer.username || customer.full_name || customer.id;
    notifyCustomer.appendChild(option);
  });

  showReferrals();
}

function showCustomers(list) {
  customerList.innerHTML = '';

  if (!list.length) {
    customerList.textContent = 'No customers found.';
    return;
  }

  list.forEach(customer => {
    const item = document.createElement('div');
    item.className = 'item';

    const name = document.createElement('h3');
    name.textContent = customer.full_name || customer.username || 'Customer';

    const details = document.createElement('p');
    details.textContent =
      'Username: ' + (customer.username || '-') +
      ' | Email: ' + (customer.email || '-') +
      ' | Mobile: ' + (customer.mobile || '-');

    const code = document.createElement('p');
    code.textContent = 'Referral Code: ' + (customer.referral_code || '-');

    item.append(name, details, code);
    customerList.appendChild(item);
  });
}

async function loadOrders() {
  const { data, error } = await supabase
    .from('orders')
    .select('id, user_id, products_id, order_status, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    orderList.textContent = 'Orders load error: ' + error.message;
    return;
  }

  orderList.innerHTML = '';

  if (!data || data.length === 0) {
    orderList.textContent = 'No orders found.';
    return;
  }

  data.forEach(order => {
    const item = document.createElement('div');
    item.className = 'item';

    const heading = document.createElement('h3');
    heading.textContent = 'Order #' + order.id;

    const details = document.createElement('p');
    details.textContent =
      'Customer ID: ' + order.user_id +
      ' | Status: ' + (order.order_status || 'Not set');

    item.append(heading, details);
    orderList.appendChild(item);
  });
}

function showReferrals() {
  referralList.innerHTML = '';

  const referred = customers.filter(customer => customer.referred_by);

  if (!referred.length) {
    referralList.textContent = 'No referred accounts found.';
    return;
  }

  referred.forEach(customer => {
    const item = document.createElement('div');
    item.className = 'item';

    const name = document.createElement('p');
    name.textContent =
      (customer.full_name || customer.username || 'Customer') +
      ' — Referred by account ID: ' + customer.referred_by;

    item.appendChild(name);
    referralList.appendChild(item);
  });
}

sendNotification.addEventListener('click', async () => {
  const user_id = notifyCustomer.value;
  const title = notificationTitle.value.trim();
  const message = notificationText.value.trim();

  if (!user_id || !title || !message) {
    notificationStatus.textContent = 'Select customer and enter title and message.';
    return;
  }

  sendNotification.disabled = true;
  notificationStatus.textContent = 'Sending...';

  const { error } = await supabase
    .from('notifications')
    .insert({ user_id, title, message });

  if (error) {
    notificationStatus.textContent = 'Error: ' + error.message;
  } else {
    notificationStatus.textContent = 'Notification sent successfully.';
    notificationTitle.value = '';
    notificationText.value = '';
  }

  sendNotification.disabled = add fund;
});

document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('main section').forEach(section => {
      section.classList.add('hidden');
    });

    document.getElementById(button.dataset.section).classList.remove('hidden');
  });
});

document.getElementById('customerSearch').addEventListener('input', event => {
  const search = event.target.value.toLowerCase();

  showCustomers(customers.filter(customer =>
    (customer.full_name || '').toLowerCase().includes(search) ||
    (customer.username || '').toLowerCase().includes(search) ||
    (customer.email || '').toLowerCase().includes(search)
  ));
});

document.getElementById('logoutButton').addEventListener('click', async () => {
  await supabase.auth.signOut();
  window.location.href = 'admin-login.html';
});

async function startAdminPanel() {
  const allowed = await verifyAdmin();

  if (!allowed) return;

  await loadCustomers();
  await loadOrders();
}

startAdminPanel();
