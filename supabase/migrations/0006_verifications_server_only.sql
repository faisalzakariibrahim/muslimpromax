-- Verifications are written only by the verify-prayer Edge Function (service
-- role). Users may read their own, but can no longer insert, edit or delete
-- them, so a client can't forge a "passed" proof or wipe its rate-limit history.

drop policy "own verifications" on public.verifications;
create policy "read own verifications" on public.verifications
  for select to authenticated
  using (user_id = (select auth.uid()));
