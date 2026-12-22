import { sql } from "./db";

export async function consumeRateLimit(bucketKey: string, limit: number, windowMs: number): Promise<boolean> {
  const rows = await sql<{ hit_count: number; window_started_at: string }>(
    `insert into access_rate_limits (bucket_key, window_started_at, hit_count)
     values ($1, now(), 1)
     on conflict (bucket_key) do update set
       hit_count = case
         when access_rate_limits.window_started_at <= now() - ($2::integer * interval '1 millisecond') then 1
         else access_rate_limits.hit_count + 1
       end,
       window_started_at = case
         when access_rate_limits.window_started_at <= now() - ($2::integer * interval '1 millisecond') then now()
         else access_rate_limits.window_started_at
       end
     returning hit_count, window_started_at`,
    [bucketKey, windowMs],
  );
  return (rows[0]?.hit_count ?? limit + 1) <= limit;
}
