
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let customers = [];
let selectedCustomer = null;
let paymentRequests = [];

function setText(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function customerName(customer) {
  return customer?.full_name || customer?.username || 'Customer';
}

function withTimeout(promise, label, ms = 10000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(label + ' timed out after ' + ms / 1000 + ' seconds'));
      }, ms);
    })
  ]);
}

// ADMIN VERIFICATION

async function verifyAdmin() {
  setText('adminStatus', 'Step 1: Checking Supabase session...');

  try {
    const sessionResult = await withTimeout(
      supabase.auth.getSession(),
      'Supabase session check'
    );

    if (sessionResult.error) throw sessionResult.error;

    const session = sessionResult.data?.session;

    if (!session) {
      setText('adminStatus', 'No session found. Please login again.');
      return false;
    }

    setText('adminStatus', 'Step 2: Checking admin record...');

    const adminResult = await withTimeout(
      supabase
        .from('admin_users')
        .select('user_id')
        .eq('user_id', session.user.id)
        .maybeSingle(),
      'Admin record check'
    );

    if (adminResult.error) throw adminResult.error;

    if (!adminResult.data) {
      setText('adminStatus', 'Access denied: Admin record not found.');
      return false;
    }

    setText('adminStatus', 'Admin access verified.');
    return true;

  } catch (error) {
    setText('adminStatus', 'Admin error: ' + error.message);
    console.error('Admin verification error:', error);
    return false;
  }
}

// NAVIGATION

function showSection(id) {
  document.querySelectorAll('main section').forEach(section => {
    section.classList.add('hidden');
  });

  $(id)?.classList.remove('hidden');

  if (id === 'customers') loadCustomers();
  if (id === 'orders') loadOrders();
  if (id === 'paymentRequests') loadPaymentRequests();
  if (id === 'settings') loadTestAddress();
  if (id === 'referrals') showReferrals();
}

document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => {
    showSection(button.dataset.section);
  });
});

// CUSTOMERS

async function loadCustomers() {
  const box = $('customerList');
  if (box) box.textContent = 'Loading customers...';

  try {
    const result = await withTimeout(
      supabase
        .from('profiles')
        .select(`
          id, full_name, username, email, mobile,
          referral_code, referred_by, orders_paused,
          created_at
        `)
        .order('created_at', { ascending: false }),
      'Customer loading'
    );

    if (result.error) throw result.error;

    customers = result.data || [];

    showCustomers(customers);
    fillCustomerSelect();
    showReferrals();

    setText('dashboardSummary',
      'Total customers: ' + customers.length);

  } catch (error) {
    if (box) box.textContent = 'Customer error: ' + error.message;
    console.error(error);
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

    const heading = document.createElement('h3');
    heading.textContent = customerName(customer);

    const details = document.createElement('p');
    details.textContent =
      'Username: ' + (customer.username || '-') +
      ' | Email: ' + (customer.email || '-');

    const status = document.createElement('p');
    status.textContent = customer.orders_paused
      ? 'Tasks: Paused'
      : 'Tasks: Active';

    const open = document.createElement('button');
    open.textContent = 'Open Customer';
    open.addEventListener('click', () => openCustomer(customer));

    item.append(heading, details, status, open);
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
    option.textContent = customerName(customer);
    select.appendChild(option);
  });
}

// CUSTOMER DETAILS

async function openCustomer(customer) {
  selectedCustomer = customer;
  showSection('customerDetails');

  const box = $('selectedCustomer');

  if (box) {
    box.innerHTML = '';

    [
      ['Name', customer.full_name],
      ['Username', customer.username],
      ['Email', customer.email],
      ['Mobile', customer.mobile],
      ['Referral Code', customer.referral_code],
      ['Referred By', customer.referred_by],
      ['Account ID', customer.id]
    ].forEach(([label, value]) => {
      const p = document.createElement('p');
      p.textContent = label + ': ' + (value || '-');
      box.appendChild(p);
    });
  }

  showOrderPauseStatus();

  await loadDemoWallet(customer.id);
  await loadCustomerOrders(customer.id);
}

// SIMULATION WALLET ONLY

async function loadDemoWallet(userId) {
  setText('adminWalletBalance', 'Loading demo balance...');

  try {
    const result = await withTimeout(
      supabase
        .from('demo_wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle(),
      'Demo wallet loading'
    );

    if (result.error) throw result.error;

    setText(
      'adminWalletBalance',
      '$' + Number(result.data?.balance || 0).toFixed(2) +
      ' (SIMULATION)'
    );

  } catch (error) {
    setText('adminWalletBalance', 'Demo wallet error: ' + error.message);
  }
}

async function adjustDemoBalance(amount) {
  if (!selectedCustomer) {
    setText('walletAdjustmentStatus', 'Select a customer first.');
    return;
  }

  if (!Number.isFinite(amount) || amount === 0) {
    setText('walletAdjustmentStatus', 'Enter a valid demo amount.');
    return;
  }

  setText('walletAdjustmentStatus', 'Updating demo balance...');

  try {
    const result = await withTimeout(
      supabase.rpc('admin_adjust_demo_balance', {
        p_user_id: selectedCustomer.id,
        p_amount: amount
      }),
      'Demo balance update'
    );

    if (result.error) throw result.error;

    setText('walletAdjustmentStatus', 'Demo balance updated.');

    await loadDemoWallet(selectedCustomer.id);

    if ($('walletAdjustmentAmount')) {
      $('walletAdjustmentAmount').value = '';
    }

  } catch (error) {
    setText('walletAdjustmentStatus', 'Error: ' + error.message);
  }
}

$('addWalletBalance')?.addEventListener('click', () => {
  const amount = Number($('walletAdjustmentAmount')?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter an amount greater than zero.');
    return;
  }

  adjustDemoBalance(amount);
});

$('deductWalletBalance')?.addEventListener('click', () => {
  const amount = Number($('walletAdjustmentAmount')?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter an amount greater than zero.');
    return;
  }

  adjustDemoBalance(-amount);
});

// TASK PAUSE / RESUME

function showOrderPauseStatus() {
  if (!selectedCustomer) return;

  const paused = selectedCustomer.orders_paused === true;

  setText(
    'customerOrderStatus',
    paused ? 'Tasks are PAUSED' : 'Tasks are ACTIVE'
  );

  if ($('pauseOrders')) $('pauseOrders').disabled = paused;
  if ($('resumeOrders')) $('resumeOrders').disabled = !paused;
}

async function setOrdersPaused(paused) {
  if (!selectedCustomer) {
    setText('customerOrderStatus', 'Select a customer first.');
    return;
  }

  setText('customerOrderStatus', 'Saving...');

  try {
    const result = await withTimeout(
      supabase
        .from('profiles')
        .update({ orders_paused: paused })
        .eq('id', selectedCustomer.id)
        .select('id, orders_paused')
        .maybeSingle(),
      'Task setting update'
    );

    if (result.error) throw result.error;
    if (!result.data) throw new Error('No customer updated.');

    selectedCustomer.orders_paused = result.data.orders_paused;

    customers = customers.map(customer =>
      customer.id === selectedCustomer.id
        ? { ...customer, orders_paused: result.data.orders_paused }
        : customer
    );

    showOrderPauseStatus();
    showCustomers(customers);

    setText(
      'customerOrderStatus',
      paused ? 'Tasks paused.' : 'Tasks resumed.'
    );

  } catch (error) {
    setText('customerOrderStatus', 'Error: ' + error.message);
  }
}

$('pauseOrders')?.addEventListener('click', () => setOrdersPaused(true));
$('resumeOrders')?.addEventListener('click', () => setOrdersPaused(false));

// CUSTOMER TASKS

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  if (!box) return;

  box.textContent = 'Loading tasks...';

  try {
    const result = await withTimeout(
      supabase
        .from('orders')
        .select('id, order_status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      'Customer tasks loading'
    );

    if (result.error) throw result.error;

    box.innerHTML = '';

    if (!result.data?.length) {
      box.textContent = 'No tasks found.';
      return;
    }

    result.data.forEach(order => {
      const item = document.createElement('div');
      item.className = 'item';
      item.textContent =
        'Task #' + order.id + ' | Status: ' + order.order_status;

      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = 'Task error: ' + error.message;
  }
}

// ALL TASKS

async function loadOrders() {
  const box = $('orderList');
  if (!box) return;

  box.textContent = 'Loading tasks...';

  try {
    const result = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .order('created_at', { ascending: false }),
      'Tasks loading'
    );

    if (result.error) throw result.error;

    box.innerHTML = '';

    if (!result.data?.length) {
      box.textContent = 'No tasks found.';
      return;
    }

    result.data.forEach(order => {
      const item = document.createElement('div');
      item.className = 'item';
      item.textContent =
        'Task #' + order.id +
        ' | Customer ID: ' + order.user_id +
        ' | Status: ' + order.order_status;

      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = 'Task error: ' + error.message;
  }
}

// REFERRALS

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

// TEST REQUESTS - VIEW ONLY

async function loadPaymentRequests() {
  const box = $('paymentRequestList');
  if (!box) return;

  box.textContent = 'Loading test requests...';
  setText('paymentSummary', 'Loading test requests...');

  try {
    const result = await withTimeout(
      supabase
        .from('payment_requests')
        .select('id, user_id, request_type, amount, status, created_at')
        .order('created_at', { ascending: false }),
      'Test requests loading'
    );

    if (result.error) throw result.error;

    paymentRequests = result.data || [];

    const pending = paymentRequests.filter(
      request => request.status === 'pending'
    ).length;

    setText('paymentSummary', 'Pending test requests: ' + pending);

    box.innerHTML = '';

    if (!paymentRequests.length) {
      box.textContent = 'No test requests found.';
      return;
    }

    paymentRequests.forEach(request => {
      const customer = customers.find(
        item => item.id === request.user_id
      );

      const item = document.createElement('div');
      item.className = 'item';

      const heading = document.createElement('h3');
      heading.textContent =
        request.request_type.toUpperCase() + ' TEST REQUEST';

      const details = document.createElement('p');
      details.textContent =
        'Customer: ' + customerName(customer) +
        ' | Demo amount: ' + Number(request.amount).toFixed(2) +
        ' | Status: ' + request.status +
        ' | Date: ' + new Date(request.created_at).toLocaleString();

      item.append(heading, details);
      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = 'Request error: ' + error.message;
    setText('paymentSummary', 'Request error: ' + error.message);
  }
}

$('refreshPaymentRequests')?.addEventListener(
  'click',
  loadPaymentRequests
);

// NOTIFICATIONS

async function sendNotice(userId, title, message, statusId) {
  if (!userId || !title || !message) {
    setText(statusId, 'Please complete all fields.');
    return;
  }

  setText(statusId, 'Sending notification...');

  try {
    const result = await withTimeout(
      supabase
        .from('notifications')
        .insert({ user_id: userId, title, message }),
      'Notification sending'
    );

    if (result.error) throw result.error;

    setText(statusId, 'Notification saved successfully.');

  } catch (error) {
    setText(statusId, 'Notification error: ' + error.message);
  }
}

$('sendNotification')?.addEventListener('click', () => {
  sendNotice(
    $('notifyCustomer')?.value,
    $('notificationTitle')?.value.trim(),
    $('notificationText')?.value.trim(),
    'notificationStatus'
  );
});

$('sendCustomerNotice')?.addEventListener('click', () => {
  if (!selectedCustomer) {
    setText('customerNoticeStatus', 'Select a customer first.');
    return;
  }

  sendNotice(
    selectedCustomer.id,
    $('customerNoticeTitle')?.value.trim(),
    $('customerNoticeMessage')?.value.trim(),
    'customerNoticeStatus'
  );
});

// CUSTOMER SEARCH

$('customerSearch')?.addEventListener('input', event => {
  const term = event.target.value.toLowerCase().trim();

  showCustomers(customers.filter(customer =>
    (customer.full_name || '').toLowerCase().includes(term) ||
    (customer.username || '').toLowerCase().includes(term) ||
    (customer.email || '').toLowerCase().includes(term)
  ));
});

// TEST LABEL SETTINGS

async function loadTestAddress() {
  setText('currentTestAddress', 'Loading...');
  setText('testAddressStatus', '');

  try {
    const result = await withTimeout(
      supabase
        .from('platform_settings')
        .select('setting_value')
        .eq('setting_key', 'trc20_test_address')
        .maybeSingle(),
      'Test label loading'
    );

    if (result.error) throw result.error;

    const value = result.data?.setting_value || '';

    setText(
      'currentTestAddress',
      value || 'No test label saved'
    );

    if ($('adminTestAddress')) {
      $('adminTestAddress').value = value;
    }

  } catch (error) {
    setText('currentTestAddress', 'Could not load test label');
    setText('testAddressStatus', error.message);
  }
}

async function saveTestAddress() {
  const input = $('adminTestAddress');
  const value = input?.value.trim();

  if (!value) {
    setText('testAddressStatus', 'Enter a test label first.');
    return;
  }

  if (value.length > 100) {
    setText('testAddressStatus', 'Test label is too long.');
    return;
  }

  setText('testAddressStatus', 'Saving...');

  try {
    const result = await withTimeout(
      supabase
        .from('platform_settings')
        .upsert({
          setting_key: 'trc20_test_address',
          setting_value: value,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'setting_key'
        }),
      'Test label saving'
    );

    if (result.error) throw result.error;

    setText('currentTestAddress', value);
    setText('testAddressStatus', 'Test label saved successfully.');

  } catch (error) {
    setText('testAddressStatus', 'Save error: ' + error.message);
  }
}

$('saveTestAddress')?.addEventListener('click', saveTestAddress);

// BACK BUTTON

$('backCustomers')?.addEventListener('click', () => {
  selectedCustomer = null;
  showSection('customers');
});

// LOGOUT

$('logoutButton')?.addEventListener('click', async () => {
  setText('adminStatus', 'Logging out...');

  try {
    const result = await supabase.auth.signOut();

    if (result.error) throw result.error;

    location.href = 'admin-login.html';

  } catch (error) {
    setText('adminStatus', 'Logout error: ' + error.message);
  }
});

// START ADMIN PANEL

async function startAdminPanel() {
  setText('adminStatus', 'Starting admin panel...');

  const allowed = await verifyAdmin();

  if (!allowed) return;

  setText('adminStatus', 'Admin access verified. Loading data...');

  await Promise.allSettled([
    loadCustomers(),
    loadOrders(),
    loadPaymentRequests()
  ]);

  setText('adminStatus', 'Admin access verified.');
}

startAdminPanel();
