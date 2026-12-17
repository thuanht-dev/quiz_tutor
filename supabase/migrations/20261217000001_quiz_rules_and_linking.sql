-- Migration: Quiz minimum duration, show_score, thang điểm 10 default (70% = 7/10),
-- shuffle on every retry, and sequential quiz linking (prerequisite_quiz_id + sort_order).
-- Also restores retry_wrong_after_fails enforcement in start_attempt.

-- ---------------------------------------------------------------------------
-- 1. Quizzes columns & defaults
-- ---------------------------------------------------------------------------
alter table public.quizzes
  add column if not exists min_duration_seconds integer default null,
  add column if not exists show_score boolean not null default true,
  add column if not exists prerequisite_quiz_id uuid references public.quizzes (id) on delete set null,
  add column if not exists sort_order integer not null default 0;

alter table public.quizzes
  drop constraint if exists quizzes_min_duration_positive;
alter table public.quizzes
  add constraint quizzes_min_duration_positive
  check (min_duration_seconds is null or min_duration_seconds > 0);

alter table public.quizzes
  drop constraint if exists quizzes_min_le_max_duration;
alter table public.quizzes
  add constraint quizzes_min_le_max_duration
  check (
    min_duration_seconds is null
    or time_limit_seconds is null
    or min_duration_seconds <= time_limit_seconds
  );

alter table public.quizzes
  drop constraint if exists quizzes_no_self_prerequisite;
alter table public.quizzes
  add constraint quizzes_no_self_prerequisite
  check (prerequisite_quiz_id is null or prerequisite_quiz_id <> id);

-- New quizzes default to pass >= 7/10 (70%) and shuffle on retry enabled
alter table public.quizzes
  alter column pass_percent set default 70,
  alter column shuffle_on_retry set default true;

create index if not exists quizzes_prerequisite_idx
  on public.quizzes (prerequisite_quiz_id)
  where prerequisite_quiz_id is not null;

create index if not exists quizzes_sort_order_idx
  on public.quizzes (sort_order, created_at);

comment on column public.quizzes.min_duration_seconds is
  'Thời gian làm tối thiểu (giây) trước khi học sinh được nộp bài. NULL = không bắt buộc.';
comment on column public.quizzes.show_score is
  'Hiển thị điểm (thang điểm 10) cho học sinh.';
comment on column public.quizzes.prerequisite_quiz_id is
  'Đề tiên quyết học sinh phải làm đạt trước khi mở đề này.';
comment on column public.quizzes.sort_order is
  'Thứ tự hiển thị đề (nhỏ hơn đứng trước).';

-- ---------------------------------------------------------------------------
-- 2. Update start_attempt: enforce prerequisite, retry_wrong_after_fails, and shuffle
-- ---------------------------------------------------------------------------
drop function if exists public.start_attempt(uuid, text, uuid, uuid);

create or replace function public.start_attempt(
  p_quiz_id uuid,
  p_guest_name text,
  p_guest_id uuid,
  p_parent_attempt_id uuid default null
)
returns public.attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz public.quizzes;
  v_prereq public.quizzes;
  v_parent public.attempts;
  v_attempt public.attempts;
  v_total int;
  v_max int;
  v_question_ids uuid[];
  v_name text;
  v_fail_count int;
  v_required int;
  v_completed_count int;
  v_shuffled_q_order jsonb;
  v_shuffled_opt_orders jsonb;
begin
  v_name := trim(coalesce(p_guest_name, ''));
  if v_name = '' or p_guest_id is null then
    raise exception 'Guest name and guest_id are required';
  end if;
  if char_length(v_name) > 64 then
    raise exception 'Guest name too long';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if v_quiz.id is null then
    raise exception 'Quiz not found';
  end if;
  if v_quiz.status <> 'published' then
    raise exception 'Quiz is not published';
  end if;

  -- Enforce prerequisite quiz (linking setting)
  if v_quiz.prerequisite_quiz_id is not null then
    select * into v_prereq
    from public.quizzes
    where id = v_quiz.prerequisite_quiz_id
      and status = 'published';

    if v_prereq.id is not null then
      if not exists (
        select 1
        from public.attempts a
        where a.quiz_id = v_prereq.id
          and a.guest_id = p_guest_id
          and a.status in ('submitted', 'expired')
          and coalesce(a.is_retry_wrong, false) = false
          and a.passed = true
      ) then
        raise exception 'Bạn cần làm đạt đề "%" trước khi mở đề này', v_prereq.title;
      end if;
    end if;
  end if;

  -- Retry-wrong flow
  if p_parent_attempt_id is not null then
    select * into v_parent
    from public.attempts
    where id = p_parent_attempt_id
      and guest_id = p_guest_id
      and quiz_id = p_quiz_id
      and status in ('submitted', 'expired');

    if v_parent.id is null then
      raise exception 'Parent attempt not found';
    end if;

    -- Reuse open retry for same parent
    select * into v_attempt
    from public.attempts
    where quiz_id = p_quiz_id
      and guest_id = p_guest_id
      and status = 'in_progress'
      and is_retry_wrong = true
      and parent_attempt_id = p_parent_attempt_id
    order by started_at desc
    limit 1;

    if v_attempt.id is not null then
      delete from public.attempts
      where quiz_id = p_quiz_id
        and guest_id = p_guest_id
        and status = 'in_progress'
        and is_retry_wrong = true
        and parent_attempt_id = p_parent_attempt_id
        and id <> v_attempt.id;

      update public.attempts
      set guest_name = v_name
      where id = v_attempt.id
      returning * into v_attempt;

      return v_attempt;
    end if;

    -- Gate retry-wrong after N failed full attempts
    v_required := coalesce(v_quiz.retry_wrong_after_fails, 3);
    if v_required = 0 then
      raise exception 'Quiz này không cho làm lại câu sai';
    end if;

    select count(*)::int into v_fail_count
    from public.attempts
    where quiz_id = p_quiz_id
      and guest_id = p_guest_id
      and coalesce(is_retry_wrong, false) = false
      and status in ('submitted', 'expired')
      and passed = false;

    if v_fail_count < v_required then
      raise exception
        'Cần chưa đạt % lần mới được làm lại câu sai (hiện %/%)',
        v_required, v_fail_count, v_required;
    end if;

    select coalesce(array_agg(aa.question_id), '{}'::uuid[])
      into v_question_ids
    from public.attempt_answers aa
    where aa.attempt_id = p_parent_attempt_id
      and aa.is_correct = false;

    if coalesce(array_length(v_question_ids, 1), 0) = 0 then
      raise exception 'No wrong answers to retry';
    end if;

    select count(*), coalesce(sum(q.points), 0)
      into v_total, v_max
    from public.questions q
    where q.id = any (v_question_ids);

    -- Also shuffle wrong questions & options when shuffle_on_retry is enabled
    v_shuffled_q_order := null;
    v_shuffled_opt_orders := null;
    if coalesce(v_quiz.shuffle_on_retry, true) = true then
      select jsonb_agg(q.id order by random())
        into v_shuffled_q_order
      from public.questions q
      where q.id = any (v_question_ids);

      select jsonb_object_agg(
        q.id,
        (
          select jsonb_agg(o.id order by random())
          from public.options o
          where o.question_id = q.id
        )
      )
      into v_shuffled_opt_orders
      from public.questions q
      where q.id = any (v_question_ids);
    end if;

    insert into public.attempts (
      quiz_id, student_id, guest_name, guest_id,
      total_questions, max_score, status,
      parent_attempt_id, is_retry_wrong,
      shuffled_question_order, shuffled_option_orders
    ) values (
      p_quiz_id, null, v_name, p_guest_id,
      v_total, v_max, 'in_progress',
      p_parent_attempt_id, true,
      v_shuffled_q_order, v_shuffled_opt_orders
    )
    returning * into v_attempt;

    return v_attempt;
  end if;

  -- Normal play: reuse open attempt
  select * into v_attempt
  from public.attempts
  where quiz_id = p_quiz_id
    and guest_id = p_guest_id
    and status = 'in_progress'
    and coalesce(is_retry_wrong, false) = false
  order by started_at desc
  limit 1;

  if v_attempt.id is not null then
    delete from public.attempts
    where quiz_id = p_quiz_id
      and guest_id = p_guest_id
      and status = 'in_progress'
      and coalesce(is_retry_wrong, false) = false
      and id <> v_attempt.id;

    update public.attempts
    set guest_name = v_name
    where id = v_attempt.id
    returning * into v_attempt;

    return v_attempt;
  end if;

  select count(*), coalesce(sum(q.points), 0)
    into v_total, v_max
  from public.quiz_questions qq
  join public.questions q on q.id = qq.question_id
  where qq.quiz_id = p_quiz_id;

  if v_total = 0 then
    raise exception 'Quiz has no questions';
  end if;

  -- Shuffle logic: shuffle questions & options on every retry (2nd attempt+)
  v_shuffled_q_order := null;
  v_shuffled_opt_orders := null;

  if coalesce(v_quiz.shuffle_on_retry, true) = true then
    select count(*) into v_completed_count
    from public.attempts
    where quiz_id = p_quiz_id
      and guest_id = p_guest_id
      and status in ('submitted', 'expired')
      and coalesce(is_retry_wrong, false) = false;

    if v_completed_count > 0 then
      select jsonb_agg(qq.question_id order by random())
        into v_shuffled_q_order
      from public.quiz_questions qq
      where qq.quiz_id = p_quiz_id;

      select jsonb_object_agg(
        q.id,
        (
          select jsonb_agg(o.id order by random())
          from public.options o
          where o.question_id = q.id
        )
      )
      into v_shuffled_opt_orders
      from public.quiz_questions qq
      join public.questions q on q.id = qq.question_id
      where qq.quiz_id = p_quiz_id;
    end if;
  end if;

  insert into public.attempts (
    quiz_id, student_id, guest_name, guest_id,
    total_questions, max_score, status,
    parent_attempt_id, is_retry_wrong,
    shuffled_question_order, shuffled_option_orders
  ) values (
    p_quiz_id, null, v_name, p_guest_id,
    v_total, v_max, 'in_progress',
    null, false,
    v_shuffled_q_order, v_shuffled_opt_orders
  )
  returning * into v_attempt;

  return v_attempt;
end;
$$;

grant execute on function public.start_attempt(uuid, text, uuid, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Update submit_attempt: enforce min_duration_seconds when not expired
-- ---------------------------------------------------------------------------
create or replace function public.submit_attempt(
  p_attempt_id uuid,
  p_answers jsonb,
  p_expired boolean default false,
  p_guest_id uuid default null
)
returns public.attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.attempts;
  v_quiz public.quizzes;
  v_answer jsonb;
  v_question_id uuid;
  v_option_id uuid;
  v_option public.options;
  v_question public.questions;
  v_score int := 0;
  v_correct int := 0;
  v_points int;
  v_is_correct boolean;
  v_percent numeric;
  v_passed boolean;
  v_allowed_question_ids uuid[];
  v_elapsed int;
  v_remaining int;
begin
  select * into v_attempt
  from public.attempts
  where id = p_attempt_id
  for update;

  if v_attempt.id is null then
    raise exception 'Attempt not found';
  end if;

  if public.is_admin() then
    null;
  elsif v_attempt.guest_id is not null then
    if p_guest_id is null or v_attempt.guest_id <> p_guest_id then
      raise exception 'Not allowed';
    end if;
  elsif v_attempt.student_id is not null and v_attempt.student_id = auth.uid() then
    null;
  else
    raise exception 'Not allowed';
  end if;

  if v_attempt.status <> 'in_progress' then
    raise exception 'Attempt already submitted';
  end if;

  select * into v_quiz from public.quizzes where id = v_attempt.quiz_id;

  -- Enforce minimum duration before submitting (skip on timeout auto-submit or admin)
  v_elapsed := greatest(0, extract(epoch from (now() - v_attempt.started_at))::int);
  if not p_expired
     and not public.is_admin()
     and v_quiz.min_duration_seconds is not null
     and v_quiz.min_duration_seconds > 0
     and (v_elapsed + 2) < v_quiz.min_duration_seconds
  then
    v_remaining := v_quiz.min_duration_seconds - v_elapsed;
    raise exception 'Cần làm bài tối thiểu % phút (còn % giây nữa mới được nộp)',
      round((v_quiz.min_duration_seconds::numeric / 60), 1),
      v_remaining;
  end if;

  if v_attempt.is_retry_wrong and v_attempt.parent_attempt_id is not null then
    select coalesce(array_agg(aa.question_id), '{}'::uuid[])
      into v_allowed_question_ids
    from public.attempt_answers aa
    where aa.attempt_id = v_attempt.parent_attempt_id
      and aa.is_correct = false;
  else
    select coalesce(array_agg(qq.question_id), '{}'::uuid[])
      into v_allowed_question_ids
    from public.quiz_questions qq
    where qq.quiz_id = v_attempt.quiz_id;
  end if;

  delete from public.attempt_answers where attempt_id = p_attempt_id;

  for v_answer in select * from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb))
  loop
    v_question_id := (v_answer->>'question_id')::uuid;
    v_option_id := nullif(v_answer->>'selected_option_id', '')::uuid;

    if not (v_question_id = any (v_allowed_question_ids)) then
      continue;
    end if;

    select * into v_question from public.questions where id = v_question_id;
    v_is_correct := false;
    v_points := 0;

    if v_option_id is not null then
      select * into v_option
      from public.options
      where id = v_option_id and question_id = v_question_id;

      if v_option.id is not null then
        v_is_correct := v_option.is_correct;
        if v_is_correct then
          v_points := v_question.points;
          v_score := v_score + v_points;
          v_correct := v_correct + 1;
        end if;

        insert into public.attempt_answers (
          attempt_id, question_id, selected_option_id,
          selected_option_label, selected_option_content,
          is_correct, points_awarded
        ) values (
          p_attempt_id, v_question_id, v_option.id,
          v_option.label, v_option.content,
          v_is_correct, v_points
        );
      end if;
    else
      insert into public.attempt_answers (
        attempt_id, question_id, selected_option_id,
        selected_option_label, selected_option_content,
        is_correct, points_awarded
      ) values (
        p_attempt_id, v_question_id, null,
        null, null,
        false, 0
      );
    end if;
  end loop;

  if v_attempt.max_score > 0 then
    v_percent := (v_score::numeric * 100) / v_attempt.max_score;
  else
    v_percent := 0;
  end if;

  v_passed := v_percent >= coalesce(v_quiz.pass_percent, 70);

  update public.attempts
  set
    score = v_score,
    correct_count = v_correct,
    submitted_at = now(),
    duration_seconds = v_elapsed,
    status = case when p_expired then 'expired'::public.attempt_status else 'submitted'::public.attempt_status end,
    passed = v_passed
  where id = p_attempt_id
  returning * into v_attempt;

  return v_attempt;
end;
$$;

grant execute on function public.submit_attempt(uuid, jsonb, boolean, uuid) to anon, authenticated;
