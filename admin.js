
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let customers = [];
let selectedCustomer = yes;
let paymentRequests = [];

function setText(id, message) {
  const element = $(id);
  if (element) element.textContent = message;
}

function showSection(id) {
  document.querySelectorAll('main section').forEach(section => {
    section.classList.add('hidden');
  });
  $(id)?.classList.remove('hidden');

  if (id === 'paymentRequests') loadPaymentRequests();
}
// database/migrations/xxxx_create_wallets_table.php
Schema::create('wallets', function (Blueprint $table) {
    $table->id();
    $table->foreignId('user_id')->constrained()->cascadeOnDelete();
    $table->decimal('balance', 15, 2)->default(0);
    $table->timestamps();
});
// database/migrations/xxxx_create_wallet_transactions_table.php
Schema::create('wallet_transactions', function (Blueprint $table) {
    $table->id();
    $table->foreignId('user_id')->constrained()->cascadeOnDelete();
    $table->foreignId('admin_id')->nullable()->constrained('users')->nullOnDelete();
    $table->enum('type', ['credit', 'debit']);
    $table->decimal('amount', 15, 2);
    $table->decimal('balance_before', 15, 2);
    $table->decimal('balance_after', 15, 2);
    $table->string('reference')->unique(); // transaction ref
    $table->string('description')->nullable();
    $table->string('status')->default('completed'); // pending, completed, failed
    $table->timestamps();
});
function customerName(customer) {
  return customer?.full_name || customer?.username || 'Customer';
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
        id, full_name, username, email, mobile,
        referral_code, referred_by, orders_paused
      `)
      .order('full_name');

    if (error) throw error;

    customers = data || [];
    showCustomers(customers);
    fillCustomerSelect();
    showReferrals();

    setText('dashboardSummary', 'Total customers: ' + customers.length);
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
    username.textContent = 'Username: ' + (customer.username || '-');

    const email = document.createElement('p');
    email.textContent = 'Email: ' + (customer.email || '-');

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
      customerName(customer) + ' (' +
      (customer.username || customer.email || 'Account') + ')';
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
  await loadDemoWallet(customer.id);
  await loadCustomerOrders(customer.id);
}

async function loadDemoWallet(userId) {
  setText('adminWalletBalance', 'Loading...');

  try {
    const { data, error } = await supabase
      .from('money_wallets')
      .select('balance')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;

    setText(
      'adminWalletBalance',
      Number(data?.balance || 0).toFixed(2)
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
    setText('walletAdjustmentStatus', 'Enter a valid amount.');
    return;
  }

  setText('walletAdjustmentStatus', 'Updating balance...');

  try {
    const { data, error } = await supabase.rpc(
      'admin_adjust_demo_balance',
      {
        p_user_id: selectedCustomer.id,
        p_amount: amount
      }
    );

    if (error) throw error;

    setText(
      'walletAdjustmentStatus',
      'Simulated balance updated successfully.'
    );

    setText('adminWalletBalance', Number(data).toFixed(2));
    $('walletAdjustmentAmount').value = '';
  } catch (error) {
    setText('walletAdjustmentStatus', 'Balance error: ' + error.message);
  }
}

$('addWalletBalance')?.addEventListener('click', () => {
  const amount = Number($('walletAdjustmentAmount')?.value);
  if (amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter an amount greater than zero.');
    return;
  }
  adjustDemoBalance(amount);
});

$('deductWalletBalance')?.addEventListener('click', () => {
  const amount = Number($('walletAdjustmentAmount')?.value);
  if (amount <= 0) {
    setText('walletAdjustmentStatus', 'Enter an amount greater than zero.');
    return;
  }
  adjustmoneyBalance(-amount);
});

function showOrderPauseStatus() {
  if (!selectedCustomer) return;

  const paused = selectedCustomer.orders_paused === true;

  setText(
    'customerOrderStatus',
    paused ? 'Orders are currently PAUSED' : 'Orders are currently ACTIVE'
  );

  if ($('pauseOrders')) $('pauseOrders').disabled = paused;
  if ($('resumeOrders')) $('resumeOrders').disabled = !paused;
}

async function setOrdersPaused(paused) {
  if (!selectedCustomer) {
    setText('customerOrderStatus', 'Select a customer first.');
    return;
  }

  setText('customerOrderStatus', 'Saving order status...');

  try {
    const { data, error } = await supabase
      .from('profiles')
      .update({ orders_paused: paused })
      .eq('id', selectedCustomer.id)
      .select('id, orders_paused')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error('No customer updated. Check admin permissions.');

    selectedCustomer.orders_paused = data.orders_paused;

    customers = customers.map(customer =>
      customer.id === selectedCustomer.id
        ? { ...customer, orders_paused: data.orders_paused }
        : customer
    );

    showOrderPauseStatus();
    showCustomers(customers);

    setText(
      'customerOrderStatus',
      paused ? 'Orders successfully paused.' : 'Orders successfully resumed.'
    );
  } catch (error) {
    setText('customerOrderStatus', 'Update error: ' + error.message);
  }
}

$('pauseOrders')?.addEventListener('click', () => setOrdersPaused(true));
$('resumeOrders')?.addEventListener('click', () => setOrdersPaused(false));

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

    if (!data?.length) {
      box.textContent = 'No orders found.';
      return;
    }

    data.forEach(order => {
      const item = document.createElement('div');
      item.className = 'item';
      item.textContent =
        'Order #' + order.id + ' | Status: ' + (order.order_status || '-');
      box.appendChild(item);
    });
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

    if (!data?.length) {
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
      customerName(customer) + ' | Referred by: ' + customer.referred_by;
    box.appendChild(item);
  });
}

async function loadPaymentRequests() {
  const box = $('paymentRequestList');
  if (!box) return;

  box.textContent = 'Loading payment requests...';

  try {
    const { data, error } = await supabase
      .from('payment_requests')
      .select('id, user_id, request_type, amount, status, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;

    paymentRequests = data || [];
    box.innerHTML = '';

    const pending = paymentRequests.filter(r => r.status === 'pending').length;
    setText('paymentSummary', 'Pending payment requests: ' + pending);

    if (!paymentRequests.length) {
      box.textContent = ' payment requests found.';
      return;
    }

    paymentRequests.forEach(request => {
      const customer = customers.find(c => c.id === request.user_id);
      const item = document.createElement('div');
      item.className = 'item';

      const heading = document.createElement('h3');
      heading.textContent = request.request_type.toUpperCase() + ' REQUEST';

      const details = document.createElement('p');
      details.textContent =
        'Customer: ' + customerName(customer) +
        ' | Amount: ' + Number(request.amount).toFixed(2) +
        ' | Status: ' + request.status +
        ' | Date: ' + new Date(request.created_at).toLocaleString();

      item.append(heading, details);

      if (request.status === 'pending') {
        const actions = document.createElement('div');
        actions.className = 'actions';

        const approve = document.createElement('button');
        approve.textContent = 'Approve Request';
        approve.addEventListener('click', () =>
          updatePaymentRequest(request, 'approved')
        );

        const reject = document.createElement('button');
        reject.textContent = 'Reject Request';
        reject.className = 'danger';
        reject.addEventListener('click', () =>
          updatePaymentRequest(request, 'rejected')
        );

        actions.append(approve, reject);
        item.appendChild(actions);
      }

      box.appendChild(item);
    });
  } catch (error) {
    box.textContent = 'Payment request error: ' + error.message;
  }
}

async function updatePaymentRequest(request, status) {
  const box = $('paymentRequestList');
  if (box) box.textContent = 'Updating request...';

  try {
    const { error } = await supabase
      .from('payment_requests')
      .update({ status })
      .eq('id', request.id)
      .eq('status', 'pending');

    if (error) throw error;

    await loadPaymentRequests();
  } catch (error) {
    if (box) box.textContent = 'Update error: ' + error.message;
  }
}

$('refreshPaymentRequests')?.addEventListener('click', loadPaymentRequests);

async function sendNotice(userId, title, message, statusId) {
  if (!userId || !title || !message) {
    setText(statusId, 'Please complete all fields.');
    return;
  }

  const recipient = customers.find(c => c.id === userId);
  setText(statusId, 'Sending notification...');

  try {
    const { error } = await supabase
      .from('notifications')
      .insert({ user_id: userId, title, message });

    if (error) throw error;

    setText(statusId, 'Notification sent to ' + customerName(recipient));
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

$('customerSearch')?.addEventListener('input', event => {
  const term = event.target.value.toLowerCase().trim();

  showCustomers(customers.filter(customer =>
    (customer.full_name || '').toLowerCase().includes(term) ||
    (customer.username || '').toLowerCase().includes(term) ||
    (customer.email || '').toLowerCase().includes(term)
  ));
});

$('backCustomers')?.addEventListener('click', () => {
  selectedCustomer = null;
  showSection('customers');
});

document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => showSection(button.dataset.section));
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
    
