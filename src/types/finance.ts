export type TransactionType = 'income' | 'expense';
export type WalletType = 'cash' | 'bank' | 'ewallet';

export type Category = {
  id: number;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  is_default: 0 | 1;
};

export type Wallet = {
  id: number;
  name: string;
  initial_balance: number;
  type: WalletType;
  created_at: string;
};

export type Transaction = {
  id: number;
  type: TransactionType;
  amount: number;
  category_id: number;
  wallet_id: number;
  description: string;
  photo_uri: string | null;
  date: string;
  created_at: string;
  updated_at: string;
};

export type Transfer = {
  id: number;
  from_wallet_id: number;
  to_wallet_id: number;
  amount: number;
  description: string;
  date: string;
  created_at: string;
};

export type AssetType = 'property' | 'vehicle' | 'investment' | 'other';

export type Asset = {
  id: number;
  name: string;
  type: AssetType;
  current_value: number;
  purchase_price: number | null;
  owned_since: string | null;
  sold_at: string | null;
  outstanding_debt: number;
  note: string;
  created_at: string;
  updated_at: string;
};

export type Budget = {
  id: number;
  category_id: number;
  amount: number;
  month: string;
  created_at: string;
};
