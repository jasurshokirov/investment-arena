alter table advance_locks drop constraint if exists advance_locks_pkey;
alter table advance_locks add primary key (game_id, from_session_index);
