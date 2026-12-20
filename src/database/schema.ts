// Static SQL only. User-provided values must go through parameterized repository queries.
export const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  UNIQUE (type, name)
);

CREATE TABLE IF NOT EXISTS wallets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  initial_balance INTEGER NOT NULL DEFAULT 0 CHECK (typeof(initial_balance) = 'integer'),
  type TEXT NOT NULL CHECK (type IN ('cash', 'bank', 'ewallet')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount > 0),
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  description TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount > 0),
  month TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (category_id, month)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_wallet_date ON transactions(wallet_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_category_date ON transactions(category_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_budgets_month ON budgets(month);

CREATE TRIGGER IF NOT EXISTS trg_transactions_category_type_insert
BEFORE INSERT ON transactions
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND type = NEW.type)
BEGIN SELECT RAISE(ABORT, 'Transaction category type mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_transactions_category_type_update
BEFORE UPDATE OF category_id, type ON transactions
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND type = NEW.type)
BEGIN SELECT RAISE(ABORT, 'Transaction category type mismatch'); END;

CREATE TRIGGER IF NOT EXISTS trg_budgets_expense_category_insert
BEFORE INSERT ON budgets
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND type = 'expense')
BEGIN SELECT RAISE(ABORT, 'Budgets require an expense category'); END;

CREATE TRIGGER IF NOT EXISTS trg_budgets_expense_category_update
BEFORE UPDATE OF category_id ON budgets
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND type = 'expense')
BEGIN SELECT RAISE(ABORT, 'Budgets require an expense category'); END;

CREATE TRIGGER IF NOT EXISTS trg_categories_protect_type
BEFORE UPDATE OF type ON categories
WHEN EXISTS (SELECT 1 FROM transactions WHERE category_id = OLD.id)
  OR EXISTS (SELECT 1 FROM budgets WHERE category_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'Category type is in use'); END;
`;

export const SCHEMA_V2 = `
CREATE TABLE IF NOT EXISTS transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  to_wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount > 0),
  description TEXT NOT NULL DEFAULT '',
  date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (from_wallet_id <> to_wallet_id)
);
CREATE INDEX IF NOT EXISTS idx_transfers_date ON transfers(date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_transfers_from_wallet ON transfers(from_wallet_id);
CREATE INDEX IF NOT EXISTS idx_transfers_to_wallet ON transfers(to_wallet_id);
`;

export const SCHEMA_V3 = `
CREATE TABLE IF NOT EXISTS assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  type TEXT NOT NULL CHECK (type IN ('property', 'vehicle', 'investment', 'other')),
  current_value INTEGER NOT NULL CHECK (typeof(current_value) = 'integer' AND current_value >= 0),
  outstanding_debt INTEGER NOT NULL DEFAULT 0 CHECK (typeof(outstanding_debt) = 'integer' AND outstanding_debt >= 0),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(type, id);
`;

export const SCHEMA_V4 = `
ALTER TABLE assets ADD COLUMN purchase_price INTEGER
  CHECK (purchase_price IS NULL OR (typeof(purchase_price) = 'integer' AND purchase_price >= 0));
`;

export const SCHEMA_V5 = `
ALTER TABLE assets ADD COLUMN owned_since TEXT;
ALTER TABLE assets ADD COLUMN sold_at TEXT;

CREATE TABLE IF NOT EXISTS asset_value_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('initial', 'valuation', 'sale')),
  old_value INTEGER CHECK (old_value IS NULL OR (typeof(old_value) = 'integer' AND old_value >= 0)),
  new_value INTEGER NOT NULL CHECK (typeof(new_value) = 'integer' AND new_value >= 0),
  date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_asset_value_events_asset ON asset_value_events(asset_id, date DESC, id DESC);

CREATE TABLE IF NOT EXISTS asset_sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL UNIQUE REFERENCES assets(id) ON DELETE RESTRICT,
  wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  sale_price INTEGER NOT NULL CHECK (typeof(sale_price) = 'integer' AND sale_price > 0),
  date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_asset_sales_wallet ON asset_sales(wallet_id);
CREATE INDEX IF NOT EXISTS idx_asset_sales_date ON asset_sales(date DESC, id DESC);

INSERT INTO asset_value_events (asset_id, kind, old_value, new_value, date)
SELECT id, 'initial', NULL, current_value, substr(created_at, 1, 10) FROM assets;
`;

export const SCHEMA_V6 = `
ALTER TABLE transactions ADD COLUMN photo_uri TEXT;
`;

export const SCHEMA_V7 = `
CREATE TABLE IF NOT EXISTS savings_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  target_amount INTEGER NOT NULL CHECK (target_amount > 0),
  target_date TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS goal_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id INTEGER NOT NULL REFERENCES savings_goals(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_goal_contributions_goal ON goal_contributions(goal_id, date DESC);

CREATE TABLE IF NOT EXISTS debts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('payable', 'receivable')),
  name TEXT NOT NULL,
  party TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  due_date TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE TABLE IF NOT EXISTS debt_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  date TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_debt_payments_debt ON debt_payments(debt_id, date DESC);
`;

export const SCHEMA_V8 = `
ALTER TABLE debts ADD COLUMN purchase_category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT;
ALTER TABLE debt_payments ADD COLUMN transaction_id INTEGER REFERENCES transactions(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_debt_payments_transaction ON debt_payments(transaction_id);
`;

export const SCHEMA_V9 = `
CREATE TABLE IF NOT EXISTS recurring_bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount > 0),
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  frequency TEXT NOT NULL CHECK (frequency IN ('once', 'weekly', 'monthly')),
  anchor_day INTEGER NOT NULL CHECK (anchor_day BETWEEN 1 AND 31),
  next_due_date TEXT NOT NULL,
  reminder_days INTEGER CHECK (reminder_days IS NULL OR reminder_days BETWEEN 0 AND 30),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_recurring_bills_due ON recurring_bills(active, next_due_date);
CREATE TABLE IF NOT EXISTS bill_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id INTEGER NOT NULL REFERENCES recurring_bills(id) ON DELETE CASCADE,
  due_date TEXT NOT NULL,
  paid_date TEXT NOT NULL,
  transaction_id INTEGER NOT NULL UNIQUE REFERENCES transactions(id) ON DELETE RESTRICT,
  UNIQUE (bill_id, due_date)
);
CREATE INDEX IF NOT EXISTS idx_bill_payments_bill ON bill_payments(bill_id, paid_date DESC);
CREATE TRIGGER IF NOT EXISTS trg_recurring_bills_expense_category_insert
BEFORE INSERT ON recurring_bills
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND type = 'expense')
BEGIN SELECT RAISE(ABORT, 'Bills require an expense category'); END;
CREATE TRIGGER IF NOT EXISTS trg_recurring_bills_expense_category_update
BEFORE UPDATE OF category_id ON recurring_bills
WHEN NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND type = 'expense')
BEGIN SELECT RAISE(ABORT, 'Bills require an expense category'); END;
CREATE TRIGGER IF NOT EXISTS trg_categories_protect_bill_type
BEFORE UPDATE OF type ON categories
WHEN EXISTS (SELECT 1 FROM recurring_bills WHERE category_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'Bill category type is in use'); END;
`;
