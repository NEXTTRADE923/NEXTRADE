// server.js — complete runnable backend
require('dotenv').config();
const express = require('express');
const TronWeb = require('tronweb');
const axios = require('axios');
const { Pool } = require('pg');
const path = require('path');

// --- Config ---
const USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const RECEIVING_WALLET = process.env.TRON_RECEIVING_WALLET;
const TRONGRID_API_KEY = process.env.TRONGRID_API_KEY;

const tronWeb = new TronWeb({
    fullHost: 'https://api.trongrid.io',
    headers: { "TRON-PRO-API-KEY": TRONGRID_API_KEY }
});

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Create Deposit Order ---
async function createDepositOrder(customerId, baseAmount) {
    const offsetCents = await findAvailableOffset(baseAmount);
    const assignedAmount = parseFloat(baseAmount) + (offsetCents / 100);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const result = await pool.query(
        `INSERT INTO deposit_orders (customer_id, base_amount, assigned_amount, expires_at)
         VALUES ($1, $2, $3, $4) RETURNING id, assigned_amount`,
        [customerId, baseAmount, assignedAmount, expiresAt]
    );

    return {
        orderId: result.rows[0].id,
        payAmount: result.rows[0].assigned_amount,
        address: RECEIVING_WALLET,
        expiresAt
    };
}

async function findAvailableOffset(baseAmount) {
    const res = await pool.query(
        `SELECT assigned_amount FROM deposit_orders 
         WHERE base_amount = $1 AND status = 'pending' AND expires_at > NOW()`,
        [baseAmount]
    );
    const used = new Set(res.rows.map(r => Math.round((r.assigned_amount - baseAmount) * 100)));
    for (let i = 1; i <= 99; i++) if (!used.has(i)) return i;
    throw new Error('No offset slots available');
}

// --- Express Routes ---
app.post('/api/deposit/create', async (req, res) => {
    try {
        const { amount, customerId } = req.body;
        if (!amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
        const order = await createDepositOrder(customerId || 1, amount);
        res.json(order);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/deposit/status/:orderId', async (req, res) => {
    const result = await pool.query(
        'SELECT status, tx_id FROM deposit_orders WHERE id = $1',
        [req.params.orderId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(result.rows[0]);
});

// --- TronGrid Polling ---
async function checkIncomingDeposits() {
    try {
        const response = await axios.get(
            `https://api.trongrid.io/v1/accounts/${RECEIVING_WALLET}/transactions/trc20`,
            {
                params: { only_confirmed: true, contract_address: USDT_CONTRACT, limit: 50 },
                headers: { "TRON-PRO-API-KEY": TRONGRID_API_KEY }
            }
        );

        for (const tx of (response.data.data || [])) {
            if (tx.type !== 'Transfer') continue;
            if (tx.to !== RECEIVING_WALLET) continue;
            if (tx.token_info.address !== USDT_CONTRACT) continue;
            const amount = parseInt(tx.value) / 1e6;
            await matchAndConfirmDeposit(tx.transaction_id, amount);
        }
    } catch (error) {
        console.error('Poll failed:', error.message);
    }
}

async function matchAndConfirmDeposit(txId, amount) {
    const existing = await pool.query('SELECT 1 FROM deposit_orders WHERE tx_id = $1', [txId]);
    if (existing.rowCount > 0) return;

    const orderRes = await pool.query(
        `SELECT id, customer_id, base_amount FROM deposit_orders 
         WHERE assigned_amount = $1 AND status = 'pending' AND expires_at > NOW() LIMIT 1`,
        [amount]
    );
    if (orderRes.rowCount === 0) return;
    const order = orderRes.rows[0];

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query(
            `UPDATE deposit_orders SET status = 'confirmed', tx_id = $1 WHERE id = $2`,
            [txId, order.id]
        );
        await client.query(
            `UPDATE customers SET balance = balance + $1 WHERE id = $2`,
            [order.base_amount, order.customer_id]
        );
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
    } finally {
        client.release();
    }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    setInterval(checkIncomingDeposits, 30_000);
});
