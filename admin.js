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

// ADMIN VERIFICATION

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
      setText('adminStatus', 'Access denied: Not an admin.');
      await supabase.auth.signOut();
      return false;
    }

    setText('adminStatus', 'Admin access verified.');
    return true;

  } catch (error) {
    setText('adminStatus', 'Admin error: ' + error.message);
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
    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id, full_name, username, email, mobile,
        referral_code, referred_by, orders_paused
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    customers = data || [];

    showCustomers(customers);
    fillCustomerSelect();
    showReferrals();

    setText('dashboardSummary',
      'Total customers: ' + customers.length);

  } catch (error) {
    if (box) box.textContent = 'Customer error: ' + error.message;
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

// DEMO WALLET

async function loadDemoWallet(userId) {
  setText('adminWalletBalance', 'Loading...');

  try {
    const { data, error } = await supabase
      .from('demo_wallets')
      .select('balance')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;

    setText(
      'adminWalletBalance',
      '$' + Number(data?.balance || 0).toFixed(2)
    );

  } catch (error) {
    setText('adminWalletBalance', 'Error: ' + error.message);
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
    const { data, error } = await supabase.rpc(
      'admin_adjust_demo_balance',
      {
        p_user_id: selectedCustomer.id,
        p_amount: amount
      }
    );

    if (error) throw error;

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
    const { data, error } = await supabase
      .from('profiles')
      .update({ orders_paused: paused })
      .eq('id', selectedCustomer.id)
      .select('id, orders_paused')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('No customer updated.');

    selectedCustomer.orders_paused = data.orders_paused;

    customers = customers.map(c =>
      c.id === selectedCustomer.id
        ? { ...c, orders_paused: data.orders_paused }
        : c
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

// ORDERS

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  if (!box) return;

  box.textContent = 'Loading tasks...';

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('id, order_status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.innerHTML = '';

    if (!data?.length) {
      box.textContent = 'No tasks found.';
      return;
    }

    data.forEach(order => {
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

async function loadOrders() {
  const box = $('orderList');
  if (!box) return;

  box.textContent = 'Loading tasks...';

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('id, user_id, order_status, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    box.innerHTML = '';

    if (!data?.length) {
      box.textContent = 'No tasks found.';
      return;
    }

    data.forEach(order => {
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

  const referred = customers.filter(c => c.referred_by);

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

// DEMO PAYMENT REQUESTS

async function loadPaymentRequests() {
  const box = $('paymentRequestList');
  if (!box) return;

  box.textContent = 'Loading test requests...';
  setText('paymentSummary', 'Loading test requests...');

  try {
    const { data, error } = await supabase
      .from('payment_requests')
      .select('id, user_id, request_type, amount, status, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    paymentRequests = data || [];

    const pending = paymentRequests.filter(
      r => r.status === 'pending'
    ).length;

    setText('paymentSummary', 'Pending test requests: ' + pending);

    box.innerHTML = '';

    if (!paymentRequests.length) {
      box.textContent = 'No test requests found.';
      return;
    }

    paymentRequests.forEach(request => {
      const customer = customers.find(
        c => c.id === request.user_id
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

      if (request.status === 'pending') {
        const approve = document.createElement('button');
        approve.textContent = 'Approve Test Request';
        approve.addEventListener('click', () =>
          updatePaymentRequest(request, 'approved')
        );

        const reject = document.createElement('button');
        reject.textContent = 'Reject Test Request';
        reject.className = 'danger';
        reject.addEventListener('click', () =>
          updatePaymentRequest(request, 'rejected')
        );

        item.append(approve, reject);
      }

      box.appendChild(item);
    });

  } catch (error) {
    box.textContent = 'Request error: ' + error.message;
    setText('paymentSummary', 'Request error: ' + error.message);
  }
}

async function updatePaymentRequest(request, status) {
  const box = $('paymentRequestList');
  if (box) box.textContent = 'Updating test request...';

  try {
    const { data, error } = await supabase
      .from('payment_requests')
      .update({ status })
      .eq('id', request.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('Request was already updated.');

    await loadPaymentRequests();

  } catch (error) {
    if (box) box.textContent = 'Update error: ' + error.message;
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
    const { error } = await supabase
      .from('notifications')
      .insert({ user_id: userId, title, message });

    if (error) throw error;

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

// SEARCH

$('customerSearch')?.addEventListener('input', event => {
  const term = event.target.value.toLowerCase().trim();

  showCustomers(customers.filter(customer =>
    (customer.full_name || '').toLowerCase().includes(term) ||
    (customer.username || '').toLowerCase().includes(term) ||
    (customer.email || '').toLowerCase().includes(term)
  ));
});

// TEST ADDRESS SETTINGS

async function loadTestAddress() {
  setText('currentTestAddress', 'Loading...');
  setText('testAddressStatus', '');

  try {
    const { data, error } = await supabase
      .from('platform_settings')
      .select('setting_value')
      .eq('setting_key', 'trc20_test_address')
      .maybeSingle();

    if (error) throw error;

    const address = data?.setting_value || '';

    setText(
      'currentTestAddress',
      address || 'No test address saved'
    );

    if ($('adminTestAddress')) {
      $('adminTestAddress').value = address;
    }

  } catch (error) {
    setText('currentTestAddress', 'Could not load test address');
    setText('testAddressStatus', error.message);
  }
}

async function saveTestAddress() {
  const input = $('adminTestAddress');
  const address = input?.value.trim();

  if (!address) {
    setText('testAddressStatus', 'Enter a test label first.');
    return;
  }

  if (address.length > 100) {
    setText('testAddressStatus', 'Test label is too long.');
    return;
  }

  setText('testAddressStatus', 'Saving...');

  try {
    const { data: existing, error: readError } = await supabase
      .from('platform_settings')
      .select('setting_key')
      .eq('setting_key', 'trc20_test_address')
      .maybeSingle();

    if (readError) throw readError;

    let result;

    if (existing) {
      result = await supabase
        .from('platform_settings')
        .update({
          setting_value: address,
          updated_at: new Date().toISOString()
        })
        .eq('setting_key', 'trc20_test_address');
    } else {
      result = await supabase
        .from('platform_settings')
        .insert({
          setting_key: 'trc20_test_address',
          setting_value: address
        });
    }

    if (result.error) throw result.error;

    setText('currentTestAddress', address);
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
  const { error } = await supabase.auth.signOut();

  if (error) {
    setText('adminStatus', 'Logout error: ' + error.message);
    return;
  }

  location.href = 'admin-login.html';
});

// START

async function startAdminPanel() {
  const allowed = await verifyAdmin();
  if (!allowed) return;

  await loadCustomers();
  await loadOrders();
  await loadPaymentRequests();
}

startAdminPanel();
      
