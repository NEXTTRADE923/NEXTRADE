
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let customers = [];
let selectedCustomer = null;
let paymentRequests = [];

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function customerName(c) {
  return c?.full_name || c?.username || 'Customer';
}

function withTimeout(promise, label, ms = 12000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(label + ' timed out')), ms)
    )
  ]);
}

function addItem(container, title, description) {
  const item = document.createElement('div');
  item.className = 'item';

  const heading = document.createElement('h3');
  heading.textContent = title;

  const details = document.createElement('p');
  details.textContent = description;

  item.append(heading, details);
  container.appendChild(item);
}

// ADMIN VERIFICATION

async function verifyAdmin() {
  setText('adminStatus', 'Checking admin access...');

  try {
    const { data, error } = await withTimeout(
      supabase.auth.getSession(),
      'Session check'
    );

    if (error) throw error;

    const session = data?.session;

    if (!session) {
      setText('adminStatus', 'No session. Please login again.');
      return false;
    }

    const result = await withTimeout(
      supabase
        .from('admin_users')
        .select('user_id')
        .eq('user_id', session.user.id)
        .maybeSingle(),
      'Admin verification'
    );

    if (result.error) throw result.error;

    if (!result.data) {
      setText('adminStatus', 'Access denied: Admin record not found.');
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
  if (id === 'history') loadActivity();
  if (id === 'support') loadSupport();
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
          referral_code, referred_by, vip_level,
          task_target, assigned_orders, completed_orders,
          orders_paused, created_at
        `)
        .order('created_at', { ascending: false }),
      'Customer loading'
    );

    if (result.error) throw result.error;

    customers = result.data || [];

    showCustomers(customers);
    fillCustomerSelect();
    showReferrals();

    setText('dashboardSummary', 'Total customers: ' + customers.length);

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
    status.textContent =
      'VIP ' + (customer.vip_level || 1) +
      ' | Completed practice tasks: ' +
      Number(customer.completed_orders || 0) +
      ' | ' +
      (customer.orders_paused ? 'Paused' : 'Active');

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
  selectedCustomer = { ...customer };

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

  $('vipLevelSelect').value = String(customer.vip_level || 1);
  $('vipTaskTarget').value = String(customer.task_target || 0);

  setText('vipSettingsStatus', '');
  setText('walletAdjustmentStatus', '');

  showOrderPauseStatus();
  showTaskProgress();

  await Promise.all([
    loadDemoWallet(customer.id),
    loadCustomerOrders(customer.id)
  ]);
}

function showTaskProgress() {
  if (!selectedCustomer) return;

  const completed = Number(selectedCustomer.completed_orders || 0);
  const target = Number(selectedCustomer.task_target || 0);
  const remaining = Math.max(0, target - completed);

  setText('adminCompletedOrders', completed);
  setText('adminTotalTarget', target);
  setText('adminRemainingOrders', remaining);
}

// VIP SETTINGS

$('saveVipSettings')?.addEventListener('click', saveVipSettings);

async function saveVipSettings() {
  if (!selectedCustomer?.id) {
    setText('vipSettingsStatus', 'Select a customer first.');
    return;
  }

  const vipLevel = Number($('vipLevelSelect')?.value);
  const taskTarget = Number($('vipTaskTarget')?.value);

  if (!Number.isInteger(vipLevel) || vipLevel < 1 || vipLevel > 5) {
    setText('vipSettingsStatus', 'Select a valid VIP level.');
    return;
  }

  if (
    !Number.isSafeInteger(taskTarget) ||
    taskTarget < 0 ||
    taskTarget > 1000000
  ) {
    setText(
      'vipSettingsStatus',
      'Enter a whole number between 0 and 1000000.'
    );
    return;
  }

  const button = $('saveVipSettings');
  button.disabled = true;
  setText('vipSettingsStatus', 'Saving settings...');

  try {
    const result = await withTimeout(
      supabase.rpc('admin_update_practice_settings', {
        p_user_id: selectedCustomer.id,
        p_vip_level: vipLevel,
        p_task_target: taskTarget
      }),
      'VIP settings save'
    );

    if (result.error) throw result.error;

    selectedCustomer.vip_level = vipLevel;
    selectedCustomer.task_target = taskTarget;

    customers = customers.map(customer =>
      customer.id === selectedCustomer.id
        ? {
            ...customer,
            vip_level: vipLevel,
            task_target: taskTarget
          }
        : customer
    );

    showTaskProgress();
    showCustomers(customers);

    setText('vipSettingsStatus', 'VIP and practice target saved.');

  } catch (error) {
    setText('vipSettingsStatus', 'Save error: ' + error.message);
  } finally {
    button.disabled = false;
  }
}

// SIMULATED WALLET

async function loadDemoWallet(userId) {
  setText('adminWalletBalance', 'Loading...');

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
      Number(result.data?.balance || 0).toFixed(2) +
      ' simulated points'
    );

  } catch (error) {
    setText('adminWalletBalance', 'Error: ' + error.message);
  }
}

async function adjustDemoBalance(amount) {
  if (!selectedCustomer?.id) {
    setText('walletAdjustmentStatus', 'Select a customer first.');
    return;
  }

  setText('walletAdjustmentStatus', 'Updating simulated points...');

  try {
    const result = await withTimeout(
      supabase.rpc('admin_adjust_demo_balance', {
        p_user_id: selectedCustomer.id,
        p_amount: amount
      }),
      'Simulated balance update'
    );

    if (result.error) throw result.error;

    setText('walletAdjustmentStatus', 'Simulated points updated.');
    $('walletAdjustmentAmount').value = '';

    await loadDemoWallet(selectedCustomer.id);

  } catch (error) {
    setText('walletAdjustmentStatus', 'Error: ' + error.message);
  }
}

$('addWalletBalance')?.addEventListener('click', () => {
  const amount = Number($('walletAdjustmentAmount')?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter a valid positive amount.');
    return;
  }

  adjustDemoBalance(amount);
});

$('deductWalletBalance')?.addEventListener('click', () => {
  const amount = Number($('walletAdjustmentAmount')?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter a valid positive amount.');
    return;
  }

  adjustDemoBalance(-amount);
});

// PAUSE / RESUME PRACTICE TASKS

function showOrderPauseStatus() {
  if (!selectedCustomer) return;

  const paused = selectedCustomer.orders_paused === true;

  setText(
    'customerOrderStatus',
    paused ? 'Practice tasks are PAUSED' : 'Practice tasks are ACTIVE'
  );

  $('pauseOrders').disabled = paused;
  $('resumeOrders').disabled = !paused;
}

async function setOrdersPaused(paused) {
  if (!selectedCustomer?.id) {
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
      'Practice task setting update'
    );

    if (result.error) throw result.error;
    if (!result.data) throw new Error('No customer was updated.');

    selectedCustomer.orders_paused = result.data.orders_paused;

    customers = customers.map(customer =>
      customer.id === selectedCustomer.id
        ? { ...customer, orders_paused: paused }
        : customer
    );

    showOrderPauseStatus();
    showCustomers(customers);

    setText(
      'customerOrderStatus',
      paused ? 'Practice tasks paused.' : 'Practice tasks resumed.'
    );

  } catch (error) {
    setText('customerOrderStatus', 'Error: ' + error.message);
  }
}

$('pauseOrders')?.addEventListener('click', () => setOrdersPaused(true));
$('resumeOrders')?.addEventListener('click', () => setOrdersPaused(false));

// CUSTOMER TASK HISTORY

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  if (!box) return;

  box.textContent = 'Loading practice tasks...';

  try {
    const result = await withTimeout(
      supabase
        .from('orders')
        .select('id, order_status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      'Customer task loading'
    );

    if (result.error) throw result.error;

    box.innerHTML = '';

    if (!result.data?.length) {
      box.textContent = 'No practice tasks found.';
      return;
    }

    result.data.forEach(order => {
      addItem(
        box,
        'Practice Task',
        'ID: ' + order.id +
        ' | Status: ' + order.order_status +
        ' | Date: ' + new Date(order.created_at).toLocaleString()
      );
    });

  } catch (error) {
    box.textContent = 'Task error: ' + error.message;
  }
}

// ALL PRACTICE TASKS

async function loadOrders() {
  const box = $('orderList');
  if (!box) return;

  box.textContent = 'Loading practice tasks...';

  try {
    const result = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .order('created_at', { ascending: false }),
      'Practice task loading'
    );

    if (result.error) throw result.error;

    box.innerHTML = '';

    if (!result.data?.length) {
      box.textContent = 'No practice tasks found.';
      return;
    }

    result.data.forEach(order => {
      const customer = customers.find(c => c.id === order.user_id);

      addItem(
        box,
        'Practice Task',
        'Customer: ' + customerName(customer) +
        ' | Status: ' + order.order_status +
        ' | Date: ' + new Date(order.created_at).toLocaleString()
      );
    });

  } catch (error) {
    box.textContent = 'Task error: ' + error.message;
  }
}

// REFERRALS - DISPLAY ONLY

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
    addItem(
      box,
      customerName(customer),
      'Referred by: ' + customer.referred_by +
      ' | Referral code: ' + (customer.referral_code || '-')
    );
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
      'Test request loading'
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
      const customer = customers.find(c => c.id === request.user_id);

      addItem(
        box,
        request.request_type.toUpperCase() + ' TEST REQUEST',
        'Customer: ' + customerName(customer) +
        ' | Simulated amount: ' + Number(request.amount).toFixed(2) +
        ' | Status: ' + request.status +
        ' | Date: ' + new Date(request.created_at).toLocaleString()
      );
    });

  } catch (error) {
    box.textContent = 'Request error: ' + error.message;
    setText('paymentSummary', 'Request error: ' + error.message);
  }
}

$('refreshPaymentRequests')?.addEventListener('click', loadPaymentRequests);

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

    setText('currentTestAddress', value || 'No test label saved');

    if ($('adminTestAddress')) {
      $('adminTestAddress').value = value;
    }

  } catch (error) {
    setText('currentTestAddress', 'Could not load test label');
    setText('testAddressStatus', error.message);
  }
}

async function saveTestAddress() {
  const value = $('adminTestAddress')?.value.trim();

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
        }, { onConflict: 'setting_key' }),
      'Test label saving'
    );

    if (result.error) throw result.error;

    setText('currentTestAddress', value);
    setText('testAddressStatus', 'Test label saved.');

  } catch (error) {
    setText('testAddressStatus', 'Save error: ' + error.message);
  }
}

$('saveTestAddress')?.addEventListener('click', saveTestAddress);

// SUPPORT - READ ONLY

async function loadSupport() {
  const box = $('supportList');
  if (!box) return;

  box.textContent = 'Loading support messages...';

  try {
    const result = await withTimeout(
      supabase
        .from('support_messages')
        .select('id, user_id, message, admin_reply, status, created_at')
        .order('created_at', { ascending: false }),
      'Support loading'
    );

    if (result.error) throw result.error;

    box.innerHTML = '';

    if (!result.data?.length) {
      box.textContent = 'No support messages found.';
      return;
    }

    result.data.forEach(msg => {
      const customer = customers.find(c => c.id === msg.user_id);

      addItem(
        box,
        customerName(customer) + ' | ' + (msg.status || 'Status unavailable'),
        'Message: ' + msg.message +
        ' | Admin reply: ' + (msg.admin_reply || 'No reply yet')
      );
    });

  } catch (error) {
    box.textContent = 'Support error: ' + error.message;
  }
}

// ACTIVITY - AVAILABLE TASK RECORDS

async function loadActivity() {
  const box = $('activityList');
  if (!box) return;

  box.textContent = 'Loading activity...';

  try {
    const result = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .order('created_at', { ascending: false })
        .li
