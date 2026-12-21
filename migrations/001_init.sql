create table users (
  id text primary key,
  stage text not null,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table games (
  id text primary key,
  owner_sub text not null,
  owner_stage text not null,
  name text not null,
  status text not null,
  scenario text not null,
  base_currency text not null,
  starting_capital numeric(20, 6) not null,
  start_date date not null,
  end_date date not null,
  current_session_index integer not null default 0,
  volatility text not null,
  event_intensity text not null,
  market_conditions_mode text not null,
  benchmark_ticker text not null,
  max_position_pct numeric(8, 4) not null,
  allow_fractional boolean not null default true,
  seed text not null,
  fx_rate numeric(20, 8) not null default 1,
  data_source text not null,
  data_as_of timestamptz,
  data_note text not null default '',
  ai_mode text not null default 'deterministic',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index games_owner_idx on games (owner_sub, owner_stage, status);

create table game_assets (
  game_id text not null references games(id),
  ticker text not null,
  name text not null,
  asset_type text not null,
  sector text not null,
  beta numeric(8, 4) not null,
  primary key (game_id, ticker)
);

create table market_sessions (
  id text primary key,
  game_id text not null references games(id),
  session_index integer not null,
  session_date date not null,
  status text not null,
  input_state jsonb not null,
  output_state jsonb not null,
  market_return numeric(16, 8) not null,
  created_at timestamptz not null default now(),
  unique (game_id, session_index)
);

create table market_prices (
  game_id text not null references games(id),
  session_id text not null references market_sessions(id),
  ticker text not null,
  open numeric(20, 6) not null,
  high numeric(20, 6) not null,
  low numeric(20, 6) not null,
  close numeric(20, 6) not null,
  volume numeric(20, 2) not null,
  previous_close numeric(20, 6) not null,
  components jsonb not null,
  primary key (session_id, ticker)
);

create table market_events (
  id text primary key,
  game_id text not null references games(id),
  session_id text not null references market_sessions(id),
  scope text not null,
  headline text not null,
  summary text not null,
  magnitude numeric(8, 4) not null,
  exposures jsonb not null,
  source text not null
);

create table company_fundamentals (
  game_id text not null references games(id),
  session_id text not null references market_sessions(id),
  ticker text not null,
  revenue_growth numeric(10, 6) not null,
  gross_margin numeric(10, 6) not null,
  operating_margin numeric(10, 6) not null,
  fcf_margin numeric(10, 6) not null,
  debt_to_cash numeric(10, 6) not null,
  pe_ratio numeric(10, 4) not null,
  analyst_revision numeric(10, 6) not null,
  primary key (session_id, ticker)
);

create table macro_snapshots (
  game_id text not null references games(id),
  session_id text not null references market_sessions(id),
  payload jsonb not null,
  primary key (session_id)
);

create table portfolios (
  id text primary key,
  game_id text not null references games(id),
  participant text not null,
  display_name text not null,
  unique (game_id, participant)
);

create table cash_balances (
  portfolio_id text primary key references portfolios(id),
  currency text not null,
  amount numeric(20, 6) not null
);

create table positions (
  portfolio_id text not null references portfolios(id),
  ticker text not null,
  quantity numeric(20, 8) not null,
  average_cost numeric(20, 6) not null,
  primary key (portfolio_id, ticker)
);

create table lots (
  id text primary key,
  portfolio_id text not null references portfolios(id),
  ticker text not null,
  quantity numeric(20, 8) not null,
  remaining numeric(20, 8) not null,
  cost_per_share numeric(20, 8) not null,
  opened_at timestamptz not null default now(),
  execution_id text
);

create table orders (
  id text primary key,
  game_id text not null references games(id),
  portfolio_id text not null references portfolios(id),
  session_id text not null references market_sessions(id),
  ticker text not null,
  side text not null,
  order_type text not null,
  quantity numeric(20, 8) not null,
  status text not null,
  reject_reason text,
  submitted_at timestamptz not null default now()
);

create table executions (
  id text primary key,
  order_id text not null references orders(id),
  game_id text not null references games(id),
  portfolio_id text not null references portfolios(id),
  session_id text not null references market_sessions(id),
  ticker text not null,
  side text not null,
  quantity numeric(20, 8) not null,
  price numeric(20, 6) not null,
  slippage numeric(20, 6) not null,
  fees numeric(20, 6) not null,
  cash_delta numeric(20, 6) not null,
  realized_pnl numeric(20, 6) not null,
  executed_at timestamptz not null default now()
);

create table transactions (
  id text primary key,
  game_id text not null references games(id),
  portfolio_id text not null references portfolios(id),
  execution_id text references executions(id),
  session_id text,
  entry_type text not null,
  ticker text,
  quantity_delta numeric(20, 8) not null default 0,
  cash_delta numeric(20, 6) not null default 0,
  realized_pnl numeric(20, 6) not null default 0,
  memo text not null default '',
  created_at timestamptz not null default now()
);

create index transactions_portfolio_idx on transactions (portfolio_id, created_at);

create table ai_decisions (
  id text primary key,
  game_id text not null references games(id),
  portfolio_id text not null references portfolios(id),
  session_id text not null references market_sessions(id),
  model text not null,
  input_state_id text not null,
  decision jsonb not null,
  confidence numeric(6, 4) not null,
  thesis text not null,
  risk_assessment text not null,
  executed_order_ids jsonb not null,
  created_at timestamptz not null default now()
);

create table risk_snapshots (
  id text primary key,
  game_id text not null references games(id),
  portfolio_id text not null references portfolios(id),
  session_id text not null references market_sessions(id),
  equity numeric(20, 6) not null,
  cash numeric(20, 6) not null,
  gross_exposure numeric(10, 6) not null,
  max_position_weight numeric(10, 6) not null,
  drawdown numeric(10, 6) not null,
  created_at timestamptz not null default now()
);

create table equity_points (
  game_id text not null references games(id),
  portfolio_id text not null references portfolios(id),
  session_id text not null references market_sessions(id),
  session_index integer not null,
  equity numeric(20, 6) not null,
  primary key (portfolio_id, session_id)
);

create table game_results (
  game_id text primary key references games(id),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table advance_locks (
  game_id text primary key references games(id),
  from_session_index integer not null,
  created_at timestamptz not null default now()
);
