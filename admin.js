
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let customers = [];
let selectedCustomer = null;
let paymentRequests = [];

const ADMIN_TIMEOUT = 15000;

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value ?? '';
}

function withTimeout(promise, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(
        () => reject(new Error(label + ' timed out. Refresh and try again.')),
        ADMIN_TIMEOUT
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
  if (!value) return 'N/A';
  return new Date(value).toLocaleString();
}

function showError(id, error) {
  setText(id, 'Error: ' + (error?.message || error));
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
      button.className = action.className || '';
      button.addEventListener('click', action.onClick);
      actionBox.appendChild(button);
    });

    item.appendChild(actionBox);
  }

  container.appendChild(item);
}

function showSection(sectionId) {
  document.querySelectorAll('main section').forEach(section => {
    section.classList.add('hidden');
  });

  $(sectionId)?.classList.remove('hidden');

  if (sectionId === 'dashboard') loadDashboard();
  if (sectionId === 'customers') loadCustomers();
  if (sectionId === 'orders') loadOrders();
  if (sectionId === 'paymentRequests') loadPaymentRequests();
  if (sectionId === 'referrals') loadReferrals();
  if (sectionId === 'support') loadSupport();
  if (sectionId === 'history') loadActivity();
  if (sectionId === 'settings') loadTestAddress();
}

async function verifyAdmin() {
  try {
    setText('adminStatus', 'Checking admin access...');

    const { data: sessionData, error: sessionError } =
      await withTimeout(
        supabase.auth.getSession(),
        'Session check'
      );

    if (sessionError) throw sessionError;

    if (!sessionData.session) {
      location.href = 'admin-login.html';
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

async function loadDashboard() {
  try {
    const { count, error } = await withTimeout(
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true }),
      'Dashboard loading'
    );

    if (error) throw error;

    setText('dashboardSummary', 'Total customers: ' + (count ?? 0));

    const { count: requestCount, error: requestError } =
      await supabase
        .from('payment_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending');

    if (requestError) throw requestError;

    setText(
      'paymentSummary',
      'Pending test requests: ' + (requestCount ?? 0)
    );

  } catch (error) {
    showError('dashboardSummary', error);
  }
}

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
    loadDashboard();

  } catch (error) {
    box.textContent = 'Customer error: ' + error.message;
  }
}

function renderCustomers() {
  const box = $('customerList');
  if (!box) return;

  box.innerHTML = '';

  if (!customers.length) {
    box.textContent = 'No customers found.';
    return;
  }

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
    box.textContent = 'No matching customers.';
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

  const option = document.createElement('option');
  option.value = '';
  option.textContent = 'Select customer';
  select.appendChild(option);

  customers.forEach(customer => {
    const customerOption = document.createElement('option');
    customerOption.value = customer.id;
    customerOption.textContent = customerName(customer);
    select.appendChild(customerOption);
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
      ' | Mobile: ' + (customer.mobile || 'N/A') +
      ' | Referral code: ' + (customer.referral_code || 'N/A')
    );
  }

  $('vipLevelSelect').value = String(customer.vip_level || 1);
  $('vipTaskTarget').value = String(customer.task_target || 0);

  setText(
    'customerOrderStatus',
    customer.orders_paused ? 'Tasks are paused.' : 'Tasks are active.'
  );

  setText('adminCompletedOrders', customer.completed_orders || 0);
  setText('adminTotalTarget', customer.task_target || 0);

  const remaining = Math.max(
    0,
    Number(customer.task_target || 0) -
    Number(customer.completed_orders || 0)
  );

  setText('adminRemainingOrders', remaining);

  setText('vipSettingsStatus', '');
  setText('walletAdjustmentStatus', '');
  setText('customerNoticeStatus', '');

  await loadDemoWallet(userId);
  await loadCustomerOrders(userId);
}

async function saveVipSettings() {
  if (!selectedCustomer) {
    setText('vipSettingsStatus', 'Select a customer first.');
    return;
  }

  const vip = Number($('vipLevelSelect').value);
  const target = Number($('vipTaskTarget').value);

  if (!Number.isInteger(vip) || vip < 1 || vip > 5) {
    setText('vipSettingsStatus', 'VIP must be between 1 and 5.');
    return;
  }

  if (!Number.isInteger(target) || target < 0 || target > 1000000) {
    setText('vipSettingsStatus', 'Enter a valid whole-number target.');
    return;
  }

  const button = $('saveVipSettings');
  button.disabled = true;
  setText('vipSettingsStatus', 'Saving settings...');

  try {
    const { error } = await withTimeout(
      supabase.rpc('admin_update_practice_settings', {
        p_user_id: selectedCustomer.id,
        p_vip_level: vip,
        p_task_target: target
      }),
      'VIP settings save'
    );

    if (error) throw error;

    selectedCustomer.vip_level = vip;
    selectedCustomer.task_target = target;

    setText('adminTotalTarget', target);
    setText(
      'adminRemainingOrders',
      Math.max(0, target - Number(selectedCustomer.completed_orders || 0))
    );

    setText('vipSettingsStatus', 'VIP settings saved successfully.');
    await loadCustomers();

  } catch (error) {
    showError('vipSettingsStatus', error);
  } finally {
    button.disabled = false;
  }
}

async function loadDemoWallet(userId) {
  setText('adminWalletBalance', 'Loading...');

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('demo_wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle(),
      'Simulated wallet loading'
    );

    if (error) throw error;

    setText(
      'adminWalletBalance',
      Number(data?.balance || 0).toFixed(2) + ' practice points'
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

  const amount = Number($('walletAdjustmentAmount').value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter a valid points amount.');
    return;
  }

  const signedAmount = direction === 'add' ? amount : -amount;

  setText('walletAdjustmentStatus', 'Updating simulated points...');

  try {
    const { error } = await withTimeout(
      supabase.rpc('admin_adjust_demo_balance', {
        p_user_id: selectedCustomer.id,
        p_amount: signedAmount
      }),
      'Simulated points update'
    );

    if (error) throw error;

    setText('walletAdjustmentStatus', 'Simulated points updated.');
    $('walletAdjustmentAmount').value = '';

    await loadDemoWallet(selectedCustomer.id);

  } catch (error) {
    showError('walletAdjustmentStatus', error);
  }
}

async function setOrdersPaused(paused) {
  if (!selectedCustomer) return;

  setText('customerOrderStatus', 'Updating task status...');

  try {
    const { error } = await withTimeout(
      supabase
        .from('profiles')
        .update({ orders_paused: paused })
        .eq('id', selectedCustomer.id),
      'Task status update'
    );

    if (error) throw error;

    selectedCustomer.orders_paused = paused;

    setText(
      'customerOrderStatus',
      paused ? 'Tasks are paused.' : 'Tasks are active.'
    );

    await loadCustomers();

  } catch (error) {
    showError('customerOrderStatus', error);
  }
}

async function loadCustomerOrders(userId) {
  const box = $('customerOrders');
  if (!box) return;

  box.textContent = 'Loading customer task history...';

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('orders')
        .select('id, user_id, order_status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
      'Customer task history'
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

async function loadPaymentRequests() {
  const box = $('paymentRequestList');
  if (!box) return;

  box.textContent = 'Loading test requests...';

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('payment_requests')
        .select('id, user_id, request_type, amount, status, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      'Test request loading'
    );

    if (error) throw error;

    paymentRequests = data || [];
    box.innerHTML = '';

    if (!paymentRequests.length) {
      box.textContent = 'No test requests found.';
      return;
    }

    paymentRequests.forEach(request => {
      const customer = customers.find(c => c.id === request.user_id);

      const actions = [];

      if (request.status === 'pending') {
        actions.push({
          label: 'Mark Test Approved',
          onClick: () => updatePaymentRequest(request.id, 'approved')
        });

        actions.push({
          label: 'Reject Test',
          className: 'danger',
          onClick: () => updatePaymentRequest(request.id, 'rejected')
        });
      }

      addActionItem(
        box,
        (request.request_type || 'Test') + ' request',
        'Customer: ' + customerName(customer) +
        ' | Points: ' + request.amount +
        ' | Status: ' + request.status +
        ' | Date: ' + formatDate(request.created_at),
        actions
      );
    });

  } catch (error) {
    box.textContent = 'Test request error: ' + error.message;
  }
}

async function updatePaymentRequest(requestId, status) {
  if (!confirm('Change this test request status to ' + status + '?')) {
    return;
  }

  try {
    const { error } = await withTimeout(
      supabase
        .from('payment_requests')
        .update({ status })
        .eq('id', requestId),
      'Test request update'
    );

    if (error) throw error;

    await loadPaymentRequests();
    await loadDashboard();

  } catch (error) {
    alert('Request update error: ' + error.message);
  }
}

async function sendNotice(userId, title, message, statusId) {
  if (!userId || !title.trim() || !message.trim()) {
    setText(statusId, 'Select a customer and enter title and message.');
    return;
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
    $('customerNoticeTitle').value,
    $('customerNoticeMessage').value,
    'customerNoticeStatus'
  );

  if (success) {
    $('customerNoticeTitle').value = '';
    $('customerNoticeMessage').value = '';
  }
}

async function sendGeneralNotification() {
  const userId = $('notifyCustomer').value;

  const success = await sendNotice(
    userId,
    $('notificationTitle').value,
    $('notificationText').value,
    'notificationStatus'
  );

  if (success) {
    $('notificationTitle').value = '';
    $('notificationText').value = '';
  }
}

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
async function loadTestAddress() {
  setText('currentTestAddress', 'Loading...');

  try {
    const { data, error } = await withTimeout(
      supabase
        .from('platform_settings')
        .select('key, value')
        .eq('key', 'trc20_test_address')
        .maybeSingle(),
      'Test label loading'
    );

    if (error) throw error;

    setText(
      'currentTestAddress',
      data?.value || 'No test label'
    );

  } catch (error) {
    setText(
      'currentTestAddress',
      'Test label error: ' + error.message
    );
  }
}

startAdminPanel();
