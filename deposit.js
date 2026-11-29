
import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentUser = null;
let platformAddress = '';

async function initWallet() {
  try {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    currentUser = sessionData.session?.user;

    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    await loadBalance();
    await loadPlatformAddress();
    await loadCustomerAddress();

  } catch (error) {
    console.error(error);
    $('balance').textContent = 'Unable to load';
  }
}

async function loadBalance() {
  const { data, error } = await supabase
    .from('demo_wallets')
    .select('balance')
    .eq('user_id', currentUser.id)
    .maybeSingle();

  if (error) throw error;

  $('balance').textContent =
    '$' + Number(data?.balance || 0).toFixed(2);
}

async function loadPlatformAddress() {
  // Public test address is configured by admin.
  // Replace this lookup after creating the admin settings table.
  $('platformAddress').textContent =
    'ADMIN TEST ADDRESS NOT CONFIGURED';
}

async function loadCustomerAddress() {
  const { data, error } = await supabase
    .from('profiles')
    .select('test_wallet_address')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (error) {
    if (error.code === '42703') return;
    throw error;
  }

  $('customerWallet').value =
    data?.test_wallet_address || '';
}

async function copyAddress() {
  const address = $('platformAddress').textContent.trim();

  if (!address || address.includes('NOT CONFIGURED')) {
    $('copyStatus').textContent =
      'Admin has not configured a test address.';
    return;
  }

  try {
    await navigator.clipboard.writeText(address);
    $('copyStatus').textContent = 'Test address copied.';
  } catch {
    $('copyStatus').textContent = 'Copy unavailable.';
  }
}

async function saveWallet() {
  const address = $('customerWallet').value.trim();

  if (!address) {
    $('walletStatus').textContent =
      'Enter a test address first.';
    return;
  }

  // This field stores a test address only.
  const { error } = await supabase
    .from('profiles')
    .update({ test_wallet_address: address })
    .eq('id', currentUser.id);

  if (error) {
    $('walletStatus').textContent =
      'Could not save: ' + error.message;
    return;
  }

  $('walletStatus').textContent =
    'Test address saved successfully.';
}

async function createTestRequest(type) {
  const inputId =
    type === 'deposit' ? 'depositAmount' : 'withdrawAmount';

  const statusId =
    type === 'deposit' ? 'depositStatus' : 'withdrawStatus';

  const amount = Number($(inputId).value);

  if (!Number.isFinite(amount) || amount <= 0) {
    $(statusId).textContent = 'Enter a valid test amount.';
    return;
  }

  const { error } = await supabase
    .from('payment_requests')
    .insert({
      user_id: currentUser.id,
      request_type: type,
      amount,
      status: 'pending'
    });

  if (error) {
    $(statusId).textContent = error.message;
    return;
  }

  $(statusId).textContent =
    'Test request recorded. No funds were transferred.';

  $(inputId).value = '';
}

window.copyAddress = copyAddress;
window.saveWallet = saveWallet;
window.demoDeposit = () => createTestRequest('deposit');
window.demoWithdraw = () => createTestRequest('withdrawal');

initWallet();
