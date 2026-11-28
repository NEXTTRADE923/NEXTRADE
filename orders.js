import { supabase } from './supabase.js';

const grabButton = document.getElementById('grab');
const status = document.getElementById('status');
const orderList = document.getElementById('orderList');
const total = document.getElementById('total');

let currentUser = null;
let ordersPaused = false;

async function loadOrders() {
  try {
    status.textContent = 'Loading account...';
    grabButton.disabled = true;

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    currentUser = sessionData.session?.user;

    if (!currentUser) {
      location.href = 'login.html';
      return;
    }

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id, username, referral_code, referred_by, orders_paused')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!profile) {
      throw new Error('Customer profile not found');
    }

    ordersPaused = profile.orders_paused === true;

    orderList.textContent = 'No tasks assigned yet';
    total.textContent = 'Completed: 0';

    updateGrabButton();

  } catch (error) {
    status.textContent = error.message;
    grabButton.disabled = true;
    console.error('Task loading error:', error);
  }
}

function updateGrabButton() {
  if (ordersPaused) {
    status.textContent = 'Tasks are paused by Admin';
    grabButton.disabled = true;
    grabButton.textContent = 'Paused by Admin';
  } else {
    status.textContent = 'Account connected successfully';
    grabButton.disabled = false;
    grabButton.textContent = 'Grab Task';
  }
}

grabButton.addEventListener('click', () => {
  if (ordersPaused) {
    status.textContent = 'Tasks are paused by Admin';
    return;
  }

  status.textContent = 'Task assignment is not configured yet.';
});

loadOrders();

