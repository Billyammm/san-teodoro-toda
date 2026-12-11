-- San Teodoro TODA Express: run once in the Supabase SQL editor.
-- Column names are quoted camelCase so rows map 1:1 to src/types/toda.ts. Timestamps are epoch milliseconds.

create table if not exists routes (
  id text primary key,
  name text not null check (char_length(name) between 1 and 60),
  "baseFare" numeric not null check ("baseFare" between 0 and 1000),
  "estimatedMinutes" int not null check ("estimatedMinutes" between 1 and 120)
);

create table if not exists queue_entries (
  id text primary key,
  "bodyNumber" text not null check ("bodyNumber" ~ '^[A-Z0-9-]{1,12}$'),
  "driverName" text check (char_length("driverName") <= 40),
  "routeId" text not null,
  status text not null check (status in ('waiting', 'boarding', 'dispatched')),
  "seatsFilled" int not null check ("seatsFilled" between 0 and 4),
  "maxSeats" int not null default 4 check ("maxSeats" between 1 and 4),
  position int not null,
  "checkedInAt" bigint not null,
  "dispatchedAt" bigint
);

create table if not exists commuter_pings (
  id text primary key,
  "purokLandmark" text not null check (char_length("purokLandmark") between 1 and 60),
  "routeId" text not null,
  "passengerCount" int not null check ("passengerCount" between 1 and 4),
  note text check (char_length(note) <= 60),
  status text not null check (status in ('waiting', 'claimed', 'picked_up', 'cancelled')),
  "claimedByBodyNo" text,
  "createdAt" bigint not null
);

create table if not exists trip_logs (
  id text primary key,
  "bodyNumber" text not null,
  "routeName" text not null,
  "passengerCount" int not null check ("passengerCount" between 0 and 4),
  "dispatchedAt" bigint not null
);

-- Realtime change feed for every screen.
alter publication supabase_realtime add table routes, queue_entries, commuter_pings, trip_logs;

-- shortcut: the commuter page has no login, so the anon key may read/write every table.
-- Before a real rollout, give dispatchers Supabase Auth and limit anon to inserting/cancelling commuter_pings.
alter table routes enable row level security;
alter table queue_entries enable row level security;
alter table commuter_pings enable row level security;
alter table trip_logs enable row level security;
create policy "anon all" on routes for all to anon using (true) with check (true);
create policy "anon all" on queue_entries for all to anon using (true) with check (true);
create policy "anon all" on commuter_pings for all to anon using (true) with check (true);
create policy "anon all" on trip_logs for all to anon using (true) with check (true);
