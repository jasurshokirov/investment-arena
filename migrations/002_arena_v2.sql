alter table orders add column if not exists client_order_id text;
alter table executions add column if not exists cash_before numeric(20, 6);
alter table executions add column if not exists cash_after numeric(20, 6);
alter table market_events add column if not exists category text not null default 'market';
alter table market_events add column if not exists sentiment text not null default 'neutral';
alter table market_events add column if not exists duration_sessions integer not null default 1;
alter table market_events add column if not exists impact numeric(8, 4);

create unique index if not exists orders_client_order_uidx
  on orders (portfolio_id, client_order_id)
  where client_order_id is not null;
