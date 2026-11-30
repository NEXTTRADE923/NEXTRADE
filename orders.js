import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

const grabButton = $('grab');
const statusBox = $('status');
const orderList = $('orderList');
const totalBox = $('total');

let currentUser = null;
let isPaused = false;
let isBusy = false;

function showStatus(message) {
  if (statusBox) statusBox.textContent = message;
}

function updateButton() {
  if (!grabButton) return;

  grabButton.disabled = isPaused || isBusy;
  grabButton.textContent = isPaused
    ? 'Paused by Admin'
    : isBusy
      ? 'Please wait...'
      : 'Grab Practice Task';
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

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, vip_level, orders_paused, completed_orders, assigned_orders, task_target')
      .eq('id', currentUser.id)
      .single();

    if (profileError) throw profileError;

    isPaused = profile.orders_paused === true;

    const { data: orders, error: ordersError } = await supabase
      .from('orders')
      .select('id, order_status, created_at')
      .eq('user_id', currentUser.id)
      .order('created_at', { ascending: false });

    if (ordersError) throw ordersError;

    const completed = (orders || []).filter(
      order => order.order_status === 'completed'
    ).length;

    if (totalBox) {
      totalBox.textContent = `Completed: ${completed}`;
    }

    if (orderList) {
      orderList.replaceChildren();

      if (!orders?.length) {
        orderList.textContent = 'No practice tasks yet';
      } else {
        orders.forEach(order => {
          const item = document.createElement('div');
          item.textContent =
            `Practice task - ${order.order_status || 'pending'}`;
          orderList.appendChild(item);
        });
      }
    }

    showStatus(
      isPaused
        ? 'Practice tasks paused by Admin'
        : `Account connected | VIP ${profile.vip_level}`
    );

    updateButton();

  } catch (error) {
    console.error('Orders loading error:', error);
    showStatus(error.message || 'Unable to load practice tasks');
    if (grabButton) grabButton.disabled = true;
  }
}

async function grabPracticeTask() {
  if (!currentUser || isPaused || isBusy) return;

  try {
    isBusy = true;
    updateButton();
    showStatus('Creating practice task...');

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('orders_paused')
      .eq('id', currentUser.id)
      .single();

    if (profileError) throw profileError;

    if (profile.orders_paused) {
      isPaused = true;
      throw new Error('Practice tasks paused by Admin');
    }

    const { data, error } = await supabase
      .from('orders')
      .insert({
        user_id: currentUser.id,
        order_status: 'pending',
        order_amount: 0,
        actual_profit: 0
      })
      .select('id, order_status, created_at')
      .single();

    if (error) throw error;

    showStatus('Practice task saved successfully');

    await loadOrders();

  } catch (error) {
    console.error('Practice task error:', error);
    showStatus(error.message || 'Could not save practice task');
  } finally {
    isBusy = false;
    updateButton();
  }
}

if (grabButton) {
  grabButton.addEventListener('click', grabPracticeTask);
}

loadOrders();

