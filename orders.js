
import { supabase } from './supabase.js';

const grabButton = document.getElementById('grab');
const status = document.getElementById('status');
const orderList = document.getElementById('orderList');
const total = document.getElementById('total');

let currentUser = null;

async function loadOrders() {
  try {
    status.textContent = 'Loading orders...';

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
      .select('id, username, referral_code, referred_by')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (error) throw error;

    if (!profile) {
      throw new Error('Customer profile not found');
    }

    status.textContent = 'Account connected successfully';
    orderList.textContent = 'No orders assigned yet';
    total.textContent = 'Completed: 0';

  } catch (error) {
    status.textContent = error.message;
    console.error(error);
  }
}

grabButton.addEventListener('click', () => {
  status.textContent =
    'Order assignment is not configured yet.';
});

loadOrders();
