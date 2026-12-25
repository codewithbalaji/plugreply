-- Our server may call every function, on every Supabase project. Until now only a default of the project said so: a new
-- project can have it switched off ("Automatically expose new tables and functions"), and then no chat works.
-- schemas/extensions.sql asks for the same. On a project with the default, nothing changes here.
alter default privileges for role postgres in schema public grant execute on functions to service_role;
grant execute on all functions in schema public to service_role;
-- Not this one: only we read the chats of the beta, by hand (schemas/operator.sql).
revoke all on function public.beta_chats(date) from service_role;
