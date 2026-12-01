import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let customers = [];
let selectedCustomer = null;

const TIMEOUT = 15000;

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value ?? '';
}

function withTimeout(promise, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(label + ' timed out. Please refresh.')),
        TIMEOUT
      )
    )
  ]);
}

function customerName(customer) {
  return customer?.full_name ||
    customer?.username ||
    customer?.email ||
    'Customer';
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : 'N/A';
}

function addItem(container, title, description) {
  if (!container) return;

  const item = document.createElement('div');
  item.className = 'item';

  const heading = document.createElement('strong');
  heading.textContent = title;

  const paragraph = document.createElement('p');
  paragraph.textContent = description || '';

  item.append(heading, paragraph);
  container.appendChild(item);
}

function addActionItem(container, title, description, actions = []) {
  if (!container) return;

  const item = document.createElement('div');
  item.className = 'item';

  const heading = document.createElement('strong');
  heading.textContent = title;

  const paragraph = document.createElement('p');
  paragraph.textContent = description || '';

  item.append(heading, paragraph);

  if (actions.length) {
    const actionBox = document.createElement('div');
    actionBox.className = 'actions';

    actions.forEach(action => {
      const button = document.createElement('button');
      button.textContent = action.label;
      if (action.className) button.className = action.className;
      button.addEventListener('click', action.onClick);
      actionBox.appendChild(button);
    });

    item.appendChild(actionBox);
  }

  container.appendChild(item);
}

function showError(id, error) {
  setText(id, 'Error: ' + (error?.message || error));
}

/* ADMIN VERIFICATION */

async function verifyAdmin() {
  setText('adminStatus', 'Checking admin access...');

  try {
    const { data: sessionData, error: sessionError } =
      await withTimeout(
        supabase.auth.getSession(),
        'Session check'
      );

    if (sessionError) throw sessionError;

    if (!sessionData?.session) {
      window.location.href = 'admin-login.html';
      return false;
    }

    const { data, error } = await withTimeout(
      supabase.rpc('is_admin'),
      'Admin verification'
    );

    if (error) throw error;

    if (data !== true) {
      setText('adminStatus', 'Access denied. Admin account required.');
      return false;
    }

    setText('adminStatus', 'Admin access verified.');
    return true;

  } catch (error) {
    showError('adminStatus', error);
    return false;
  }
}

/* NAVIGATION */

function showSection(sectionId) {
  document.querySelectorAll('main section').forEach(section => {
    section.classList.add('hidden');
  });

  $(sectionId)?.classList.remove('hidden');

  if (sectionId === 'dashboard') loadDashboard();
  if (sectionId === 'customers') loadCustomers();
  if (sectionId === 'orders') loadOrders();
  if (sectionId === 'paymentRequests') loadTestRequests();
  if (sectionId === 'referrals') loadReferrals();
  if (sectionId === 'support') loadSupport();
  if (sectionId === 'history') loadActivity();
  if (sectionId === 'settings') loadTestAddress();
}

/* DASHBOARD */

async function loadDashboard() {
  setText('dashboardSummary', 'Loading dashboard...');
  setText('paymentSummary', 'Practice panel only');

  try {
    const { count, error } = await withTimeout(
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true }),
      'Dashboard loading'
    );

    if (error) throw error;

    setText(
      'dashboardSummary',
      'Total customers: ' + (count ?? 0)
    );

    setText(
      'paymentSummary',
      'Real-money payment features are disabled. Practice system only.'
    );

  } catch (error) {
    showError('dashboardSummary', error);
  }
}

/* CUSTOMERS */

async function loadCustomers() {
  const box = $('customerList');
  if (!box) return;

  box.textContent = 'Loading customers...';

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('profiles')
        .select(`
          id,
          full_name,
          username,
          email,
          mobile,
          referral_code,
          referred_by,
          vip_level,
          account_status,
          total_orders,
          orders_paused,
          assigned_orders,
          completed_orders,
          task_target,
          created_at
        `)
        .order('created_at', { ascending: false })
        .limit(500),
      'Customer loading'
    );

    if (error) throw error;

    customers = data || [];

    renderCustomers();
    fillCustomerSelect();

    await loadDashboard();

  } catch (error) {
    box.textContent = 'Customer error: ' + error.message;
  }
}

function renderCustomers() {
  const box = $('customerList');
  if (!box) return;

  box.innerHTML = '';

  const search = ($('customerSearch')?.value || '')
    .trim()
    .toLowerCase();

  const filtered = customers.filter(customer => {
    const content = [
      customer.full_name,
      customer.username,
      customer.email,
      customer.mobile
    ].join(' ').toLowerCase();

    return content.includes(search);
  });

  if (!filtered.length) {
    box.textContent = 'No matching customers found.';
    return;
  }

  filtered.forEach(customer => {
    addActionItem(
      box,
      customerName(customer),
      'Email: ' + (customer.email || 'N/A') +
      ' | VIP: ' + (customer.vip_level || 1) +
      ' | Status: ' + (customer.account_status || 'Active'),
      [{
        label: 'Open Customer',
        onClick: () => openCustomer(customer.id)
      }]
    );
  });
}

function fillCustomerSelect() {
  const select = $('notifyCustomer');
  if (!select) return;

  select.innerHTML = '';

  const first = document.createElement('option');
  first.value = '';
  first.textContent = 'Select customer';
  select.appendChild(first);

  customers.forEach(customer => {
    const option = document.createElement('option');
    option.value = customer.id;
    option.textContent = customerName(customer);
    select.appendChild(option);
  });
}

async function openCustomer(userId) {
  selectedCustomer = customers.find(c => c.id === userId);

  if (!selectedCustomer) {
    alert('Customer not found.');
    return;
  }

  showSection('customerDetails');

  const customer = selectedCustomer;
  const details = $('selectedCustomer');

  if (details) {
    details.innerHTML = '';

    addItem(
      details,
      customerName(customer),
      'Email: ' + (customer.email || 'N/A') +
      ' | Username: ' + (customer.username || 'N/A') +
      ' | Referral code: ' + (customer.referral_code || 'N/A')
    );
  }

  if ($('vipLevelSelect')) {
    $('vipLevelSelect').value = String(customer.vip_level || 1);
  }

  if ($('vipTaskTarget')) {
    $('vipTaskTarget').value = String(customer.task_target || 0);
  }

  setText(
    'customerOrderStatus',
    customer.orders_paused ? 'Practice tasks are paused.' : 'Practice tasks are active.'
  );

  setText('adminCompletedOrders', customer.completed_orders || 0);
  setText('adminTotalTarget', customer.task_target || 0);

  setText(
    'adminRemainingOrders',
    Math.max(
      0,
      Number(customer.task_target || 0) -
      Number(customer.completed_orders || 0)
    )
  );

  setText('vipSettingsStatus', '');
  setText('walletAdjustmentStatus', '');
  setText('customerNoticeStatus', '');

  await loadDemoWallet(userId);
  await loadCustomerOrders(userId);
}

/* VIP AND PRACTICE TASK SETTINGS */

async function saveVipSettings() {
  if (!selectedCustomer) {
    setText('vipSettingsStatus', 'Select a customer first.');
    return;
  }

  const vip = Number($('vipLevelSelect')?.value);
  const target = Number($('vipTaskTarget')?.value);

  if (!Number.isInteger(vip) || vip < 1 || vip > 5) {
    setText('vipSettingsStatus', 'VIP must be between 1 and 5.');
    return;
  }

  if (!Number.isInteger(target) || target < 0 || target > 1000000) {
    setText('vipSettingsStatus', 'Enter a valid task target.');
    return;
  }

  const button = $('saveVipSettings');
  if (button) button.disabled = true;

  setText('vipSettingsStatus', 'Saving practice settings...');

  try {
    const { error } = await withTimeout(
      supabase.rpc('admin_update_practice_settings', {
        p_user_id: selectedCustomer.id,
        p_vip_level: vip,
        p_task_target: target
      }),
      'Practice settings save'
    );

    if (error) throw error;

    selectedCustomer.vip_level = vip;
    selectedCustomer.task_target = target;

    setText('adminTotalTarget', target);

    setText(
      'adminRemainingOrders',
      Math.max(
        0,
        target - Number(selectedCustomer.completed_orders || 0)
      )
    );

    setText('vipSettingsStatus', 'Practice settings saved.');

    await loadCustomers();

  } catch (error) {
    showError('vipSettingsStatus', error);
  } finally {
    if (button) button.disabled = false;
  }
}

/* PRACTICE POINTS ONLY */

async function loadDemoWallet(userId) {
  setText('adminWalletBalance', 'Loading practice points...');

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('demo_wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle(),
      'Practice points loading'
    );

    if (error) throw error;

    setText(
      'adminWalletBalance',
      'Practice points: ' + (data?.balance ?? 0)
    );

  } catch (error) {
    showError('adminWalletBalance', error);
  }
}

async function adjustDemoBalance(direction) {
  if (!selectedCustomer) {
    setText('walletAdjustmentStatus', 'Select a customer first.');
    return;
  }

  const amount = Number($('walletAdjustmentAmount')?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter a valid points amount.');
    return;
  }

  const signedAmount = direction === 'add' ? amount : -amount;

  setText('walletAdjustmentStatus', 'Updating practice points...');

  try {
    const { error } = await withTimeout(
      supabase.rpc('admin_adjust_demo_balance', {
        p_user_id: selectedCustomer.id,
        p_amount: signedAmount
      }),
      'Practice points update'
    );

    if (error) throw error;

    setText('walletAdjustmentStatus', 'Practice points updated.');

    if ($('walletAdjustmentAmount')) {
      $('walletAdjustmentAmount').value = '';
    }

    await loadDemoWallet(selectedCustomer.id);

  } catch (error) {
    showError('walletAdjustmentStatus', error);
  }
}

/* PAUSE / RESUME PRACTICE TASKS */

async function setOrdersPaused(paused) {
  if (!selectedCustomer) {
    setText('customerOrderStatus', 'Select a customer first.');
    return;
  }

  setText('customerOrderStatus', 'Updating practice task status...');

  try {
    const { error } = await withTimeout(
      supabase
        .from('profiles')
        .update({ orders_paused: paused })
        .eq('id', selectedCustomer.id),
      'Practice task status update'
    );

    if (error) throw error;

    selectedCustomer.orders_paused = paused;

    setText(
      'customerOrderStatus',
      paused ? 'Practice tasks are paused.' : 'Practice tasks are active.'
    );

    await loadCustomers();

  } catch (error) {
    showError('customerOrderStatus', error);
  }
}

/* CUSTOMER PRACTICE TASK HISTORY */

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  if (!box) return;

  box.textContent = 'Loading practice task history...';

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
      'Practice task history'
    );

    if (error) throw error;

    box.innerHTML = '';

    if (!data?.length) {
      box.textContent = 'No practice tasks found.';
      return;
    }

    data.forEach(order => {
      addItem(
        box,
        'Practice task',
        'Status: ' + order.order_status +
        ' | Date: ' + formatDate(order.created_at)
      );
    });

  } catch (error) {
    box.textContent = 'Task history error: ' + error.message;
  }
}

async function loadOrders() {
  const box = $('orderList');
  if (!box) return;

  box.textContent = 'Loading practice tasks...';

  try {
    if (!customers.length) {
      await loadCustomers();
    }

    const { data, error } = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      'Practice task loading'
    );

    if (error) throw error;

    box.innerHTML = '';

    if (!data?.length) {
      box.textContent = 'No practice tasks found.';
      return;
    }

    data.forEach(order => {
      const customer = customers.find(c => c.id === order.user_id);

      addItem(
        box,
        'Practice task',
        'Customer: ' + customerName(customer) +
        ' | Status: ' + order.order_status +
        ' | Date: ' + formatDate(order.created_at)
      );
    });

  } catch (error) {
    box.textContent = 'Task loading error: ' + error.message;
  }
}

/* REAL PAYMENT FEATURES DISABLED */

async function loadTestRequests() {
  const box = $('paymentRequestList');
  if (!box) return;

  box.textContent =
    'Real-money deposits and withdrawals are not available in this practice panel.';
}

/* NOTIFICATIONS */

async function sendNotice(userId, title, message, statusId) {
  if (!userId || !title.trim() || !message.trim()) {
    setText(statusId, 'Select a customer and enter title and message.');
    return false;
  }

  setText(statusId, 'Sending notification...');

  try {
    const { error } = await withTimeout(
      supabase
        .from('notifications')
        .insert({
          user_id: userId,
          title: title.trim(),
          message: message.trim()
        }),
      'Notification sending'
    );

    if (error) throw error;

    setText(statusId, 'Notification sent.');
    return true;

  } catch (error) {
    showError(statusId, error);
    return false;
  }
}

async function sendSelectedCustomerNotice() {
  if (!selectedCustomer) {
    setText('customerNoticeStatus', 'Select a customer first.');
    return;
  }

  const success = await sendNotice(
    selectedCustomer.id,
    $('customerNoticeTitle')?.value || '',
    $('customerNoticeMessage')?.value || '',
    'customerNoticeStatus'
  );

  if (success) {
    $('customerNoticeTitle').value = '';
    $('customerNoticeMessage').value = '';
  }
}

async function sendGeneralNotification() {
  const userId = $('notifyCustomer')?.value || '';

  const success = await sendNotice(
    userId,
    $('notificationTitle')?.value || '',
    $('notificationText')?.value || '',
    'notificationStatus'
  );

  if (success) {
    $('notificationTitle').value = '';
    $('notificationText').value = '';
  }
}

/* REFERRALS - DISPLAY ONLY */

async function loadReferrals() {
  const box = $('referralList');
  if (!box) return;

  box.textContent = 'Loading referrals...';

  try {
    if (!customers.length) await loadCustomers();

    box.innerHTML = '';

    const referred = customers.filter(c => c.referred_by);

    if (!referred.length) {
      box.textContent = 'No referral records found.';
      return;
    }

    referred.forEach(customer => {
      const referrer = customers.find(
        c => c.referral_code === customer.referred_by
      );

      addItem(
        box,
        customerName(customer),
        'Referral code used: ' + customer.referred_by +
        ' | Referred by: ' + customerName(referrer)
      );
    });

  } catch (error) {
    box.textContent = 'Referral error: ' + error.message;
  }
}

/* SUPPORT */

async function loadSupport() {
  const box = $('supportList');
  if (!box) return;

  box.textContent = 'Loading support messages...';

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('support_messages')
        .select('id, user_id, message, admin_reply, status, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      'Support loading'
    );

    if (error) throw error;

    box.innerHTML = '';

    if (!data?.length) {
      box.textContent = 'No support messages found.';
      return;
    }

    data.forEach(record => {
      const customer = customers.find(c => c.id === record.user_id);

      addItem(
        box,
        customerName(customer),
        'Message: ' + record.message +
        ' | Admin reply: ' + (record.admin_reply || 'No reply') +
        ' | Status: ' + (record.status || 'Open') +
        ' | Date: ' + formatDate(record.created_at)
      );
    });

  } catch (error) {
    box.textContent = 'Support error: ' + error.message;
  }
}

/* ACTIVITY */

async function loadActivity() {
  const box = $('activityList');
  if (!box) return;

  box.textContent = 'Loading activity...';

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      'Activity loading'
    );

    if (error) throw error;

    box.innerHTML = '';

    if (!data?.length) {
      box.textContent = 'No activity records found.';
      return;
    }

    data.forEach(order => {
      const customer = customers.find(c => c.id === order.user_id);

      addItem(
        box,
        'Practice task',
        'Customer: ' + customerName(customer) +
        ' | Status: ' + order.order_status +
        ' | Date: ' + formatDate(order.created_at)
      );
    });

  } catch (error) {
    box.textContent = 'Activity error: ' + error.message;
  }
}

/* SETTINGS - NO CRYPTO ADDRESS */

async function loadTestAddress() {
  setText(
    'currentTestAddress',
    'Crypto address settings are disabled. Practice mode only.'
  );
}

function saveTestAddress() {
  setText(
    'testAddressStatus',
    'Real crypto addresses and transfers are disabled.'
  );
}

/* BUTTONS AND EVENTS */

function connectAdminControls() {
  document.querySelectorAll('[data-section]').forEach(button => {
    button.addEventListener('click', () => {
      const section = button.dataset.section;
      if (section) showSection(section);
    });
  });

  $('customerSearch')?.addEventListener('input', renderCustomers);

  $('saveVipSettings')?.addEventListener('click', saveVipSettings);

  $('addWalletBalance')?.addEventListener('click', () => {
    adjustDemoBalance('add');
  });

  $('deductWalletBalance')?.addEventListener('click', () => {
    adjustDemoBalance('deduct');
  });

  $('pauseOrders')?.addEventListener('click', () => {
    setOrdersPaused(true);
  });

  $('resumeOrders')?.addEventListener('click', () => {
    setOrdersPaused(false);
  });

  $('sendCustomerNotice')?.addEventListener(
    'click',
    sendSelectedCustomerNotice
  );

  $('sendNotification')?.addEventListener(
    'click',
    sendGeneralNotification
  );

  $('refreshPaymentRequests')?.addEventListener(
    'click',
    loadTestRequests
  );

  $('saveTestAddress')?.addEventListener(
    'click',
    saveTestAddress
  );

  $('backCustomers')?.addEventListener('click', () => {
    showSection('customers');
  });

  $('logoutButton')?.addEventListener('click', async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      window.location.href = 'admin-login.html';
    }
  });
}

/* START ADMIN PANEL */

async function startAdminPanel() {
  connectAdminControls();

  const allowed = await verifyAdmin();

  if (!allowed) return;

  showSection('dashboard');

  await loadCustomers();
}

startAdminPanel();
