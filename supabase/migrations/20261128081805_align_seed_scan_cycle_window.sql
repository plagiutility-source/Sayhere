-- Dev seed only: the seeded businesses were created with
-- scan_reset_at = now() + 30 days while their scan events are days old, so
-- the current cycle started after the events and the per-location counters
-- read 0 even though scans_used reports the seeded scans. Align each seeded
-- tenant's cycle with its own earliest scan event.
update public.businesses b
set scan_reset_at = fixed.reset_at
from (
  select business_id, min(created_at) + interval '30 days' as reset_at
  from public.scan_events
  group by business_id
) fixed
where b.id = fixed.business_id
  and b.id in (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'
  )
  and b.scan_reset_at > fixed.reset_at;
