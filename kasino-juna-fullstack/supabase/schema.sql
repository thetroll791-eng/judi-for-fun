-- ============================================================
-- KASINO JUNA FULLSTACK — skema Supabase (Postgres)
-- Jalankan sekali di SQL Editor Supabase (atau psql).
-- State disimpan per-instansi (baris tunggal id=1).
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists kasino_state (
  id          int primary key default 1,
  payload     jsonb not null,
  updated_at  timestamptz not null default now()
);

-- kunci agar hanya ada satu baris state
insert into kasino_state (id, payload) values (1, '{}')
on conflict (id) do nothing;

-- ---------- RPC dipakai server Node ----------
-- ping koneksi
create or replace function kasino_ping()
returns jsonb language sql as $$
  select jsonb_build_object('ok', true);
$$;

-- muat seluruh state
create or replace function kasino_state_load()
returns jsonb language plpgsql as $$
declare
  p jsonb;
begin
  select payload into p from kasino_state where id = 1;
  if p is null then
    return jsonb_build_object('ok', true, 'data', null);
  end if;
  return jsonb_build_object('ok', true, 'data', p);
end;
$$;

-- simpan seluruh state (dipanggil server dengan service key)
create or replace function kasino_state_save(payload jsonb)
returns jsonb language plpgsql as $$
begin
  insert into kasino_state (id, payload, updated_at) values (1, payload, now())
  on conflict (id) do update set payload = excluded.payload, updated_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- grant untuk service role (server Node memakai service key)
grant execute on function kasino_ping() to service_role;
grant execute on function kasino_state_load() to service_role;
grant execute on function kasino_state_save(jsonb) to service_role;
