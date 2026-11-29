CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE,
  balance NUMERIC(20,6) DEFAULT 0
);

CREATE TABLE deposit_orders (
  id SERIAL PRIMARY KEY,
  customer_id INT NOT NULL REFERENCES customers(id),
  base_amount NUMERIC(20,6) NOT NULL,
  assigned_amount NUMERIC(20,6) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  tx_id VARCHAR(64) UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_pending_orders ON deposit_orders (status, expires_at);
