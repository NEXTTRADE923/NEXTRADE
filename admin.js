import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

const adminStatus = $('adminStatus');
const customerList = $('customerList');
const orderList = $('orderList');
const referralList = $('referralList');

let customers = [];
let selectedCustomer = null;

function showSection(id) {
  document.querySelectorAll('main section').forEach(section => {
    section.classList.add('hidden');
  });

  $(id)?.classList.remove('hidden');
}

async function verifyAdmin() {
  try {
    adminStatus.textContent = 'Checking admin access...';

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
      adminStatus.textContent = 'Admin account not authorized';
      return false;
    }

    adminStatus.textContent = 'Admin access verified';
    return true;

  } catch (error) {
    adminStatus.textContent = 'Error: ' + error.message;
    return false;
  }
}

async function loadCustomers() {
  customerList.textContent = 'Loading customers...';

  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, username, email, mobile, referral_code, referred_by')
      .order('full_name');

    if (error) throw error;

    customers = data || [];
    showCustomers(customers);
    fillCustomerSelect();
    showReferrals();

    $('dashboardSummary').textContent =
      'Total customers: ' + customers.length;

  } catch (error) {
    customerList.textContent = 'Customer error: ' + error.message;
  }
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
    name.textContent =
      customer.full_name || customer.username || 'Customer';

    const email = document.createElement('p');
    email.textContent = 'Email: ' + (customer.email || '-');

    const username = document.createElement('p');
    username.textContent = 'Username: ' + (customer.username || '-');

    const open = document.createElement('button');
    open.textContent = 'Open Customer';
    open.addEventListener('click', () => openCustomer(customer));

    item.append(name, username, email, open);
    customerList.appendChild(item);
  });
}

function fillCustomerSelect() {
  ['notifyCustomer'].forEach(id => {
    const select = $(id);
    if (!select) return;

    select.innerHTML = '<option value="">Select customer</option>';

    customers.forEach(customer => {
      const option = document.createElement('option');
      option.value = customer.id;
      option.textContent =
        customer.username || customer.full_name || customer.id;
      select.appendChild(option);
    });
  });
}

async function openCustomer(customer) {
  selectedCustomer = customer;

  showSection('customerDetails');

  $('selectedCustomer').innerHTML = '';

  const fields = [
    ['Name', customer.full_name],
    ['Username', customer.username],
    ['Email', customer.email],
    ['Mobile', customer.mobile],
    ['Referral Code', customer.referral_code],
    ['Account ID', customer.id]
  ];

  fields.forEach(([label, value]) => {
    const p = document.createElement('p');
    p.textContent = label + ': ' + (value || '-');
    $('selectedCustomer').appendChild(p);
  });

  await loadCustomerOrders(customer.id);
}

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  box.textContent = 'Loading orders...';

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('id, order_status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.innerHTML = '';

    if (!data || !data.length) {
      box.textContent = 'No orders found.';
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

    $('customerOrderStatus').textContent =
      'Orders found: ' + data.length;

  } catch (error) {
    box.textContent = 'Order error: ' + error.message;
  }
}

async function loadOrders() {
  orderList.textContent = 'Loading orders...';

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('id, user_id, order_status, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    orderList.innerHTML = '';

    if (!data || !data.length) {
      orderList.textContent = 'No orders found.';
      return;
    }

    data.forEach(order => {
      const item = document.createElement('div');
      item.className = 'item';
      item.textContent =
        'Order #' + order.id +
        ' | Customer: ' + order.user_id +
        ' | Status: ' + (order.order_status || '-');
      orderList.appendChild(item);
    });

  } catch (error) {
    orderList.textContent = 'Orders error: ' + error.message;
  }
}

function showReferrals() {
  referralList.innerHTML = '';

  const referred = customers.filter(c => c.referred_by);

  if (!referred.length) {
    referralList.textContent = 'No referred accounts found.';
    return;
  }

  referred.forEach(customer => {
    const item = document.createElement('div');
    item.className = 'item';
    item.textContent =
      (customer.username || customer.full_name || 'Customer') +
      ' | Referred account ID: ' + customer.referred_by;
    referralList.appendChild(item);
  });
}

async function sendNotice(userId, title, message, statusElement) {
  if (!userId || !title || !message) {
    statusElement.textContent = 'Complete all fields.';
    return;
  }

  statusElement.textContent = 'Sending...';

  try {
    const { error } = await supabase
      .from('notifications')
      .insert({
        user_id: userId,
        title,
        message
      });

    if (error) throw error;

    statusElement.textContent = 'Notification sent successfully.';

  } catch (error) {
    statusElement.textContent = 'Error: ' + error.message;
  }
}

$('sendNotification').addEventListener('click', async () => {
  await sendNotice(
    $('notifyCustomer').value,
    $('notificationTitle').value.trim(),
    $('notificationText').value.trim(),
    $('notificationStatus')
  );
});

$('sendCustomerNotice').addEventListener('click', async () => {
  if (!selectedCustomer) return;

  await sendNotice(
    selectedCustomer.id,
    $('customerNoticeTitle').value.trim(),
    $('customerNoticeMessage').value.trim(),
    $('customerNoticeStatus')
  );
});

$('customerSearch').addEventListener('input', event => {
  const term = event.target.value.toLowerCase();

  showCustomers(customers.filter(customer =>
    (customer.full_name || '').toLowerCase().includes(term) ||
    (customer.username || '').toLowerCase().includes(term) ||
    (customer.email || '').toLowerCase().includes(term)
  ));
});

$('backCustomers').addEventListener('click', () => {
  showSection('customers');
});

document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => {
    showSection(button.dataset.section);
  });
});

$('logoutButton').addEventListener('click', async () => {
  await supabase.auth.signOut();
  location.href = 'admin-login.html';
});

async function startAdminPanel() {
  const allowed = await verifyAdmin();
  if (!allowed) return;

  await loadCustomers();
  await loadOrders();
}

startAdminPanel();
  
