-- QuetzalQuest initial schema (DESIGN.md v1.2 §6).
-- Access model (§6.3): the server connects as the table owner through the pooler.
--   * user context  : SET LOCAL ROLE authenticated + request.jwt.claims -> RLS applies
--   * system context: owner role, RLS not forced, every statement filters user_id explicitly
-- No SECURITY DEFINER functions. No PostgREST access for app data (anon has no grants).

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY INVOKER)
-- ---------------------------------------------------------------------------
create or replace function public.tg_set_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.word_count(t text) returns integer
language sql immutable security invoker set search_path = '' as $$
  select case when t is null or btrim(t) = '' then 0
              else coalesce(array_length(regexp_split_to_array(btrim(t), '\s+'), 1), 0) end
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  self_reported_level text not null check (self_reported_level in ('A1','A2','B1','B2','C1','C2')),
  timezone text not null check (char_length(timezone) between 1 and 64),
  goals jsonb not null default '{"daily_words":100,"weekly_journals":3,"daily_reviews":20}'::jsonb,
  preferences jsonb not null default '{}'::jsonb,
  ai_consent_at timestamptz,
  onboarded_at timestamptz,
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.tg_set_updated_at();

-- ---------------------------------------------------------------------------
-- Reference / seed tables
-- ---------------------------------------------------------------------------
create table public.skills (
  slug text primary key check (slug ~ '^[a-z_]+\.[a-z0-9_]+$'),
  category text not null check (category in ('grammar','tense','verb_form','subject_verb_agreement','vocabulary',
    'preposition','article','word_order','sentence_structure','punctuation','naturalness','context')),
  name_id text not null,
  name_en text not null,
  level_min text not null check (level_min in ('A1','A2','B1','B2','C1','C2')),
  description_id text not null
);

create table public.writing_prompts (
  id uuid primary key default gen_random_uuid(),
  text_id text not null,
  category_slug text not null,
  difficulty text not null check (difficulty in ('santai','menengah','menantang')),
  active boolean not null default true
);

create table public.achievements (
  code text primary key,
  name_id text not null,
  description_id text not null,
  criteria jsonb not null,
  xp_bonus integer not null default 0 check (xp_bonus between 0 and 200)
);

-- ---------------------------------------------------------------------------
-- Journals
-- ---------------------------------------------------------------------------
create table public.journal_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  is_seed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index journal_categories_user_name on public.journal_categories (user_id, lower(name));

create table public.journals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text check (char_length(title) <= 120),
  id_text text not null default '' check (char_length(id_text) <= 6000),
  en_text text not null default '' check (char_length(en_text) <= 6000),
  status text not null default 'draft' check (status in ('draft','evaluated')),
  archived_at timestamptz,
  is_pinned boolean not null default false,
  category_id uuid,
  prompt_id uuid references public.writing_prompts (id) on delete set null,
  difficulty text check (difficulty in ('santai','menengah','menantang')),
  written_at timestamptz not null default now(),
  id_word_count integer not null default 0,
  en_word_count integer not null default 0,
  content_version integer not null default 1,
  legacy_source text check (legacy_source in ('indexeddb_v1')),
  legacy_id integer,
  legacy_feedback_text text check (char_length(legacy_feedback_text) <= 20000),
  search_tsv tsvector generated always as (
    to_tsvector('simple', coalesce(title,'') || ' ' || id_text || ' ' || en_text)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, legacy_source, legacy_id),
  check ((legacy_source is null) = (legacy_id is null)),
  foreign key (category_id, user_id) references public.journal_categories (id, user_id)
    on delete set null (category_id)
);
create index journals_list on public.journals (user_id, is_pinned desc, written_at desc);
create index journals_search on public.journals using gin (search_tsv);

-- Word counts and content_version are maintained by the database, never by callers.
create or replace function public.tg_journals_maintain() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.id_word_count := public.word_count(new.id_text);
  new.en_word_count := public.word_count(new.en_text);
  if tg_op = 'UPDATE' then
    if new.id_text is distinct from old.id_text
       or new.en_text is distinct from old.en_text
       or new.title is distinct from old.title then
      new.content_version := old.content_version + 1;
    else
      new.content_version := old.content_version;
    end if;
    new.written_at := old.written_at;          -- never overwritten on edit (audit B5)
    new.updated_at := now();
  end if;
  return new;
end $$;
create trigger journals_maintain before insert or update on public.journals
  for each row execute function public.tg_journals_maintain();

create table public.journal_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  journal_id uuid not null,
  content_version integer not null,
  title text,
  id_text text not null,
  en_text text not null,
  reason text not null check (reason in ('conflict_overwrite','pre_evaluation','periodic')),
  created_at timestamptz not null default now(),
  foreign key (journal_id, user_id) references public.journals (id, user_id) on delete cascade
);
create index journal_versions_journal on public.journal_versions (journal_id, created_at desc);

create table public.journal_hints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  journal_id uuid not null,
  phrase text not null check (char_length(phrase) between 1 and 80),
  result jsonb not null,
  model text not null,
  created_at timestamptz not null default now(),
  foreign key (journal_id, user_id) references public.journals (id, user_id) on delete cascade
);
create index journal_hints_journal on public.journal_hints (journal_id);

-- ---------------------------------------------------------------------------
-- Evaluations
-- ---------------------------------------------------------------------------
create table public.journal_evaluations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  journal_id uuid not null,
  request_id uuid not null,
  revision integer not null check (revision >= 1),
  counts_for_stats boolean not null default false,
  content_version integer not null,
  status text not null default 'pending' check (status in ('pending','succeeded','failed')),
  failure_code text check (failure_code in ('TIMEOUT','INVALID_OUTPUT','SAFETY_BLOCK','PROVIDER_ERROR','BUDGET','AI_UNAVAILABLE')),
  lease_expires_at timestamptz,
  result jsonb,
  schema_version text not null,
  prompt_version text not null,
  model text not null,
  meaning_preserved text check (meaning_preserved in ('yes','partial','no')),
  cefr_estimate text check (cefr_estimate in ('A1','A2','B1','B2','C1','C2')),
  cefr_confidence text check (cefr_confidence in ('high','medium','low')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (id, user_id),
  unique (journal_id, request_id),
  unique (journal_id, revision),
  check (status <> 'succeeded' or result is not null),
  check (status <> 'failed' or failure_code is not null),
  check (not counts_for_stats or status = 'succeeded'),
  foreign key (journal_id, user_id) references public.journals (id, user_id) on delete cascade
);
create unique index journal_evaluations_one_pending on public.journal_evaluations (journal_id) where status = 'pending';
create unique index journal_evaluations_one_stats on public.journal_evaluations (journal_id) where counts_for_stats;
create index journal_evaluations_user on public.journal_evaluations (user_id, created_at desc);

create table public.evaluation_sentences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  evaluation_id uuid not null,
  idx integer not null check (idx >= 0 and idx < 60),
  original text not null,
  corrected text not null,
  natural_alternative text,
  status text not null check (status in ('correct','has_errors','suggestion_only','meaning_mismatch')),
  id_segment text,
  tenses_used text[] not null default '{}',
  learning_point text,
  unique (id, user_id),
  unique (evaluation_id, idx),
  foreign key (evaluation_id, user_id) references public.journal_evaluations (id, user_id) on delete cascade
);

create table public.evaluation_issues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  sentence_id uuid not null,
  kind text not null check (kind in ('grammar_error','word_choice','naturalness')),
  category text not null,
  skill_slug text not null references public.skills (slug),
  original_span text not null,
  span_start integer,
  span_end integer,
  corrected_span text not null,
  explanation text not null,
  rule_name text,
  rule_pattern text,
  verb_detail jsonb,
  example_en text,
  confidence text not null check (confidence in ('high','medium','low')),
  ambiguity_note text,
  foreign key (sentence_id, user_id) references public.evaluation_sentences (id, user_id) on delete cascade
);
create index evaluation_issues_sentence on public.evaluation_issues (sentence_id);

create table public.self_correction_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  sentence_id uuid not null,
  attempt_no integer not null check (attempt_no between 1 and 3),
  attempt_text text not null check (char_length(attempt_text) between 1 and 600),
  verdict text not null check (verdict in ('fixed','partially_fixed','not_fixed')),
  reason text not null,
  revealed_before boolean not null default false,
  created_at timestamptz not null default now(),
  unique (sentence_id, attempt_no),
  foreign key (sentence_id, user_id) references public.evaluation_sentences (id, user_id) on delete cascade
);

-- Sentences whose correction the learner chose to reveal (EVAL-11).
create table public.sentence_reveals (
  user_id uuid not null references public.profiles (id) on delete cascade,
  sentence_id uuid not null,
  revealed_at timestamptz not null default now(),
  primary key (sentence_id),
  foreign key (sentence_id, user_id) references public.evaluation_sentences (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Learning profile
-- ---------------------------------------------------------------------------
create table public.error_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  source_type text not null check (source_type in ('journal','exercise','speaking')),
  source_id uuid not null,
  journal_id uuid,
  skill_slug text not null references public.skills (slug),
  kind text not null check (kind in ('grammar_error','word_choice','naturalness')),
  confidence text not null check (confidence in ('high','medium')),
  original_span text,
  corrected_span text,
  occurred_at timestamptz not null default now(),
  foreign key (journal_id, user_id) references public.journals (id, user_id) on delete cascade
);
create index error_records_skill on public.error_records (user_id, skill_slug, occurred_at);
create index error_records_source on public.error_records (source_id);

create table public.learning_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  activity_type text not null check (activity_type in ('journal_evaluated','self_correction_attempt','exercise_answered',
    'practice_session_completed','vocab_review','vocab_session_completed','speaking_session_completed',
    'listening_session_completed','mission_bonus','achievement_bonus')),
  source_key text not null check (char_length(source_key) between 1 and 120),
  source_id uuid,
  local_date date not null,
  qualifies_streak boolean not null default false,
  xp integer not null default 0 check (xp between 0 and 400),
  active_seconds integer not null default 0 check (active_seconds between 0 and 14400),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, activity_type, source_key)
);
create index learning_activities_date on public.learning_activities (user_id, local_date);

-- ---------------------------------------------------------------------------
-- Vocabulary
-- ---------------------------------------------------------------------------
create table public.vocabulary_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  term text not null check (char_length(btrim(term)) between 1 and 80),
  sense_key text not null default '' check (char_length(sense_key) <= 40),
  part_of_speech text check (char_length(part_of_speech) <= 30),
  definition_en text check (char_length(definition_en) <= 400),
  translation_id text check (char_length(translation_id) <= 200),
  synonyms text[] not null default '{}' check (cardinality(synonyms) <= 3),
  antonyms text[] not null default '{}' check (cardinality(antonyms) <= 3),
  examples jsonb not null default '[]'::jsonb,
  usage_note_id text check (char_length(usage_note_id) <= 400),
  ipa text check (char_length(ipa) <= 80),
  context_sentence text check (char_length(context_sentence) <= 600),
  source_type text check (source_type in ('evaluation','manual','tutor')),
  source_id uuid,
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  status text not null default 'new' check (status in ('new','learning','learned')),
  ease numeric(4,2) not null default 2.50 check (ease >= 1.30),
  interval_days integer not null default 0 check (interval_days >= 0),
  reps integer not null default 0,
  lapses integer not null default 0,
  last_rating smallint check (last_rating between 1 and 4),
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index vocabulary_items_term on public.vocabulary_items (user_id, lower(term), sense_key);
create index vocabulary_items_due on public.vocabulary_items (user_id, due_at);
create trigger vocabulary_items_updated_at before update on public.vocabulary_items
  for each row execute function public.tg_set_updated_at();

create table public.vocabulary_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id uuid not null,
  request_id uuid not null,
  rating smallint not null check (rating between 1 and 4),
  reviewed_at timestamptz not null default now(),
  prev_interval integer not null,
  new_interval integer not null,
  prev_ease numeric(4,2) not null,
  new_ease numeric(4,2) not null,
  mode text not null check (mode in ('flashcard','quiz')),
  unique (user_id, request_id),
  foreign key (item_id, user_id) references public.vocabulary_items (id, user_id) on delete cascade
);
create index vocabulary_reviews_user on public.vocabulary_reviews (user_id, reviewed_at);

-- ---------------------------------------------------------------------------
-- Practice
-- ---------------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  skill_slug text not null references public.skills (slug),
  type text not null check (type in ('fill_blank','multiple_choice','sentence_correction','verb_conjugation',
    'word_arrangement','translation_challenge','error_identification','contextual_grammar')),
  level text not null check (level in ('A1','A2','B1','B2','C1','C2')),
  origin text not null check (origin in ('generated','from_user_sentence')),
  prompt jsonb not null,
  answer_key jsonb not null,
  source_error_id uuid,
  model text not null,
  prompt_version text not null,
  quality_flags jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (user_id is not null or (source_error_id is null and origin = 'generated'))
);
create index exercises_shared on public.exercises (skill_slug, level, type) where user_id is null;
create index exercises_user on public.exercises (user_id) where user_id is not null;

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill_plan jsonb not null,
  item_ids uuid[] not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  answered integer not null default 0,
  score numeric(4,3),
  unique (id, user_id)
);
create index practice_sessions_user on public.practice_sessions (user_id, started_at desc);

create table public.exercise_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  skill_slug text not null references public.skills (slug),
  answer jsonb not null,
  is_correct boolean not null,
  credit numeric(2,1) not null check (credit in (0, 0.5, 1)),
  feedback jsonb not null,
  time_ms integer check (time_ms between 0 and 3600000),
  created_at timestamptz not null default now(),
  unique (session_id, exercise_id),
  foreign key (session_id, user_id) references public.practice_sessions (id, user_id) on delete cascade
);
create index exercise_attempts_user on public.exercise_attempts (user_id, created_at);

-- ---------------------------------------------------------------------------
-- Speaking (Phase D tables; routes gated off until Phase D)
-- ---------------------------------------------------------------------------
create table public.speaking_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null check (mode in ('conversation','roleplay','daily_challenge','listen_repeat','dictation','comprehension')),
  scenario text,
  accent text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  user_turns integer not null default 0,
  summary jsonb,
  unique (id, user_id)
);

create table public.speaking_turns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null,
  role text not null check (role in ('user','partner')),
  transcript text not null check (char_length(transcript) <= 2000),
  transcript_edited boolean not null default false,
  asr_source text check (asr_source in ('web_speech','server')),
  asr_confidence numeric,
  duration_ms integer,
  words_per_minute numeric,
  target_text text,
  feedback jsonb,
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.speaking_sessions (id, user_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Tutor
-- ---------------------------------------------------------------------------
create table public.tutor_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default 'Percakapan baru' check (char_length(title) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create trigger tutor_conversations_updated_at before update on public.tutor_conversations
  for each row execute function public.tg_set_updated_at();

create table public.tutor_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null,
  role text not null check (role in ('user','tutor')),
  content text not null check (char_length(content) between 1 and 8000),
  actions jsonb not null default '[]'::jsonb,
  grounding jsonb,
  created_at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references public.tutor_conversations (id, user_id) on delete cascade
);
create index tutor_messages_conv on public.tutor_messages (conversation_id, created_at);

create table public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  horizon_days integer not null check (horizon_days in (7, 14)),
  items jsonb not null,
  based_on jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Gamification (Phase E reads; tables exist so the ledger is complete)
-- ---------------------------------------------------------------------------
create table public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_code text not null references public.achievements (code),
  earned_at timestamptz not null default now(),
  evidence jsonb not null default '{}'::jsonb,
  unique (user_id, achievement_code)
);

create table public.user_missions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  period text not null check (period in ('day','week')),
  period_start date not null,
  code text not null,
  target integer not null check (target > 0),
  progress integer not null default 0,
  completed_at timestamptz,
  unique (user_id, period, period_start, code)
);

-- ---------------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  route text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  thinking_tokens integer,
  latency_ms integer not null,
  outcome text not null,
  est_cost_usd numeric(10,6) not null default 0,
  created_at timestamptz not null default now()
);
create index ai_usage_day on public.ai_usage (created_at);

create table public.rate_limit_counters (
  user_id uuid not null references public.profiles (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (user_id, bucket, window_start)
);

-- Survives the cascade on purpose (no FK). user_id is replaced by an HMAC once completed.
create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  status text not null check (status in ('requested','deleting','verifying','completed','failed','failed_permanent')),
  attempts integer not null default 0,
  last_error_code text,
  next_attempt_at timestamptz not null default now(),
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);
create index account_deletion_open on public.account_deletion_requests (status, next_attempt_at)
  where status in ('requested','deleting','verifying','failed');
