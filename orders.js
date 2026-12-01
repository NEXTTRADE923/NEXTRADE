import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

const grabButton = $('grab');
const statusBox = $('status');
const orderList = $('orderList');
const totalBox = $('total');
const vipBox = $('vip');

let currentUser = null;
let isPaused = false;
let isBusy = false;
let activeProducts = [];

function showStatus(message) {
  if (statusBox) statusBox.textContent = message;
}

function updateButton() {
  if (!grabButton) return;

  grabButton.disabled =
    isPaused || isBusy || !activeProducts.length;

  grabButton.textContent = isPaused
    ? 'Paused'
    : isBusy
      ? 'Please wait...'
      : !activeProducts.length
        ? 'No Active Products'
        : 'Grab Task';
}

function addText(parent, tag, text, className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.appendChild(el);
}

function renderOrders(orders) {
  if (!orderList) return;

  orderList.replaceChildren();

  if (!orders.length) {
    orderList.textContent = 'No tasks yet.';
    return;
  }

  orders.forEach(order => {
    const card = document.createElement('div');
    card.style.cssText =
      'background:#18263a;padding:14px;margin:12px 0;border-radius:9px';

    addText(
      card,
      'h3',
      order.product_name || 'Practice Product'
    );

    addText(
      card,
      'p',
      'Status: ' + (order.order_status || 'pending')
    );

    addText(
      card,
      'p',
      'real points: ' + Number(order.real_points || 2)
    );

    addText(
      card,
      'small',
      order.created_at
        ? new Date(order.created_at).toLocaleString()
        : ''
    );

    orderList.appendChild(card);
  });
}

async function loadOrders() {
  try {
    showStatus('Loading account...');

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    currentUser = sessionData.session?.user;

    if (!currentUser) {
      location.href = 'login.html';
      return;
    }

    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .select(
          'id, vip_level, orders_paused, completed_orders, task_target'
        )
        .eq('id', currentUser.id)
        .single();

    if (profileError) throw profileError;

    isPaused = profile.orders_paused === true;

    if (vipBox) {
      vipBox.textContent = 'VIP ' + (profile.vip_level || 1);
    }

    const { data: products, error: productError } =
      await supabase
        .from('products')
        .select('id, product_name, description')
        .eq('is_active', true)
        .order('created_at', { ascending: true });

    if (productError) throw productError;

    activeProducts = products || [];

    const { data: orders, error: ordersError } =
      await supabase
        .from('orders')
        .select(
          'id, product_name, order_status, practice_points, created_at'
        )
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false });

    if (ordersError) throw ordersError;

    const completed = (orders || []).filter(
      order =>
        String(order.order_status).toLowerCase() === 'completed'
    ).length;

    if (totalBox) {
      totalBox.textContent = 'Completed: ' + completed;
    }

    renderOrders(orders || []);

    showStatus(
      isPaused
        ? 'tasks paused for despite'
        : 'Account connected | VIP ' + (profile.vip_level || 1)
    );

    updateButton();

  } catch (error) {
    console.error('Orders loading error:', error);
    showStatus('Error: ' + error.message);
    if (grabButton) grabButton.disabled = true;
  }
}

async function grabPracticeTask() {
  if (!currentUser || isPaused || isBusy) return;

  if (!activeProducts.length) {
    showStatus('No active practice products available.');
    return;
  }

  try {
    isBusy = true;
    updateButton();
    showStatus('Creating real task...');

    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .select('orders_paused')
        .eq('id', currentUser.id)
        .single();

    if (profileError) throw profileError;

    if (profile.orders_paused) {
      isPaused = true;
      throw new Error('real tasks paused.');
    }

    const product =
      activeProducts[
        Math.floor(Math.random() * activeProducts.length)
      ];

    const { error } = await supabase
      .from('orders')
      .insert({
        user_id: currentUser.id,
        product_name: product.product_name,
        order_status: 'pending',
        order_amount: 10,
        actual_profit: 2,
        real_points: +
      });

    if (error) throw error;

    showStatus('task created successfully.');

    await loadOrders();

  } catch (error) {
    console.error('real task error:', error);
    showStatus('Error: ' + error.message);
  } finally {
    isBusy = false;
    updateButton();
  }
}

if (grabButton) {
  grabButton.addEventListener('click', grabPracticeTask);
}

loadOrders();
