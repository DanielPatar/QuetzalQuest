-- RLS, grants and column privileges (DESIGN.md v1.2 §6.3).
-- Supabase grants ALL on new public tables to anon/authenticated/service_role by default privileges,
-- so everything is revoked first and only what the access matrix allows is granted back.

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on table public.%I from anon, authenticated', t.tablename);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('revoke all on table public.%I from service_role', t.tablename);
    end if;
  end loop;
end $$;

revoke execute on all functions in schema public from anon;

-- ---------------------------------------------------------------------------
-- Reference tables: read-only for signed-in users
-- ---------------------------------------------------------------------------
grant select on public.skills, public.writing_prompts, public.achievements to authenticated;
create policy skills_read on public.skills for select to authenticated using (true);
create policy prompts_read on public.writing_prompts for select to authenticated using (active);
create policy achievements_read on public.achievements for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- User-owned tables
-- ---------------------------------------------------------------------------
grant select, insert, delete on public.profiles to authenticated;
grant update (display_name, self_reported_level, timezone, goals, preferences, ai_consent_at, onboarded_at)
  on public.profiles to authenticated;
create policy profiles_own on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, delete on public.journal_categories to authenticated;
grant insert (id, name) on public.journal_categories to authenticated;
grant update (name) on public.journal_categories to authenticated;
create policy journal_categories_own on public.journal_categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, delete on public.journals to authenticated;
grant insert (id, title, id_text, en_text, archived_at, is_pinned, category_id, prompt_id, difficulty)
  on public.journals to authenticated;
grant update (title, id_text, en_text, archived_at, is_pinned, category_id, prompt_id, difficulty)
  on public.journals to authenticated;
create policy journals_own on public.journals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, delete on public.tutor_conversations to authenticated;
grant insert (id, title) on public.tutor_conversations to authenticated;
grant update (title) on public.tutor_conversations to authenticated;
create policy tutor_conversations_own on public.tutor_conversations for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- System-derived tables: SELECT own rows only, no write grants
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['journal_versions','journal_hints','journal_evaluations','evaluation_sentences',
    'evaluation_issues','self_correction_attempts','sentence_reveals','error_records','learning_activities',
    'vocabulary_items','vocabulary_reviews','practice_sessions','exercise_attempts','speaking_sessions',
    'speaking_turns','tutor_messages','study_plans','user_achievements','user_missions','ai_usage',
    'rate_limit_counters'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
                   t || '_read_own', t);
  end loop;
end $$;

-- Server-only tables: exercises, account_deletion_requests -> no grants, no policies.
