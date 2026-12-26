-- Signing up: nobody takes over an account by changing its email (plans/sign-up-and-welcome.md, "Security").

-- The email of an account never changes: that isn't in the product. But anybody who is signed in can ask Supabase for it
-- from their own browser. A stranger could name a customer's email, and when the customer opens Supabase's link, the
-- stranger's password and sign-ins would open the account that now has the customer's email. So the wish is refused, and
-- so is a change that was asked for before this rule was there. By hand, in SQL, an email can still be corrected.
-- deleted_at: when Supabase deletes a user but keeps the row ("soft delete"), it scrambles email_change too, also an
-- empty one. That isn't a wish.
create or replace function public.refuse_email_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'EMAIL_STAYS';
end $$;
revoke all on function public.refuse_email_change() from public, anon, authenticated;
create trigger on_auth_user_email_change before update on auth.users
  for each row
  when (new.deleted_at is null and (coalesce(new.email_change, '') not in ('', coalesce(old.email_change, ''))
    or (new.email is distinct from old.email and new.email = old.email_change)))
  execute function public.refuse_email_change();
