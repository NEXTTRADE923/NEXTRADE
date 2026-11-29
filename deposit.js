import { supabase } from './supabase.js';

const $ = id => document.getElementById(id);

let currentUser = null;

async function initWallet() {
  try {
    const { data, error } =
      await supabase.auth.getSession();

    if (error) throw error;

    currentUser = data.session?.user;

    if (!currentUser) {
      window.location.href = 'login.html';
      return;
    }

    await Promise.all([
      loadBalance(),
      loadPlatformAddress(),
      loadCustomerAddress()
    ]);

  } catch (error) {
    console.error('Wallet error:', error);
    setText('balance', 'Unable to load');
    setText('platformAddress', 'Unable to load test address');
  }
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

async function loadBalance() {
  const { data, error } = await supabase
    .from('demo_wallets')
    .select('balance')
    .eq('user_id', currentUser.id)
    .maybeSingle();

  if (error) throw error;

  const balance = Number(data?.balance || 0);

  setText('balance', '$' + balance.toFixed(2));
}

async function loadPlatformAddress() {
  const { data, error } = await supabase
    .from('platform_settings')
    .select('setting_value')
    .eq('setting_key', 'trc20_test_address')
    .maybeSingle();

  if (error) throw error;

  setText(
    'platformAddress',
    data?.setting_value || 'No test address configured'
  );
}

async function loadCustomerAddress() {
  const { data, error } = await supabase
    .from('profiles')
    .select('test_wallet_address')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (error) throw error;

  const input = $('customerWallet');

  if (input) {
    input.value = data?.test_wallet_address || '';
  }
}

async function copyAddress() {
  const address = $('platformAddress')?.textContent.trim();

  if (
    !address ||
    address === 'No test address configured' ||
    address === 'Unable to load test address'
  ) {
    setText('copyStatus', 'No test address available.');
    return;
  }

  try {
    await navigator.clipboard.writeText(address);
    setText('copyStatus', 'Test address copied.');
  } catch (error) {
    setText('copyStatus', 'Copy unavailable.');
  }
}

async function saveWallet() {
  const address = $('customerWallet')?.value.trim();

  if (!address) {
    setText('walletStatus', 'Enter a test address.');
    return;
  }

  const { error } = await supabase
    .from('profiles')
    .update({
      test_wallet_address: address
    })
    .eq('id', currentUser.id);

  if (error) {
    setText('walletStatus', error.message);
    return;
  }

  setText('walletStatus', 'Test address saved successfully.');
}

async function createTestRequest(type) {
  const inputId =
    type === 'deposit' ? 'depositAmount' : 'withdrawAmount';

  const statusId =
    type === 'deposit' ? 'depositStatus' : 'withdrawStatus';

  const input = $(inputId);
  const amount = Number(input?.value);

  if (!Number.isFinite(amount) || amount <= 0) {
    setText(statusId, 'Enter a valid test amount.');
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
    setText(statusId, 'Request error: ' + error.message);
    return;
  }

  setText(
    statusId,
    'Test request saved. No money was transferred.'
  );

  input.value = '';
}

window.copyAddress = copyAddress;
window.saveWallet = saveWallet;

window.demoDeposit = () =>
  createTestRequest('deposit');

window.demoWithdraw = () =>
  createTestRequest('withdrawal');

initWallet();

