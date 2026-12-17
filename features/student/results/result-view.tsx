"use client";

import { useEffect, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Home,
  Lock,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { PendingLink } from "@/components/shared/pending-link";
import { cn } from "@/lib/utils";
import {
  formatDuration,
  formatScore10Value,
  percentToScore10,
  scoreOnTen,
  scorePercent,
} from "@/lib/utils/format";
import { playEncourageTone, playPassFanfare } from "@/lib/utils/sounds";
import { useQuizSession } from "@/stores/quiz-session";
import { isAIEnabled } from "@/lib/repositories";
import type { Attempt, AttemptAnswer, Quiz } from "@/types/database";
import { AIExplainButton } from "@/features/student/results/ai-explain-button";

const CONFETTI_COLORS = [
  "#4F46E5",
  "#3B82F6",
  "#8B5CF6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#06B6D4",
  "#6366F1",
];

function pseudoRandom(seed: number) {
  const x = Math.sin(seed + 1) * 10000;
  return x - Math.floor(x);
}

function ConfettiBurst({ active, big }: { active: boolean; big: boolean }) {
  const pieces = useMemo(() => {
    if (!active) return [];
    const count = big ? 72 : 20;
    return Array.from({ length: count }).map((_, i) => {
      const r1 = pseudoRandom(i);
      const r2 = pseudoRandom(i + 100);
      const r3 = pseudoRandom(i + 200);
      const r4 = pseudoRandom(i + 300);
      const r5 = pseudoRandom(i + 400);
      const r6 = pseudoRandom(i + 500);
      const angle = (Math.PI * 2 * i) / count + r1 * 0.4;
      const distance = big ? 120 + r2 * 220 : 60 + r2 * 100;
      return {
        id: i,
        x: Math.cos(angle) * distance,
        y: Math.sin(angle) * distance + (big ? 40 : 20),
        delay: r3 * 0.35,
        duration: 1.4 + r4 * 1.4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rotate: 200 + r5 * 520,
        width: 6 + r6 * 7,
        round: r1 > 0.55,
      };
    });
  }, [active, big]);

  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className={cn("absolute left-1/2 top-1/3", p.round ? "rounded-full" : "rounded-sm")}
          style={{
            width: p.width,
            height: p.round ? p.width : p.width * 0.4,
            backgroundColor: p.color,
            boxShadow: `0 0 0 1px ${p.color}33`,
          }}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.4, rotate: 0 }}
          animate={{
            x: p.x,
            y: p.y + (big ? 180 : 80),
            opacity: [0, 1, 1, 0],
            scale: [0.4, 1.1, 1, 0.8],
            rotate: p.rotate,
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: "easeOut",
          }}
        />
      ))}
      {big
        ? Array.from({ length: 36 }).map((_, i) => (
            <motion.span
              key={`fall-${i}`}
              className="absolute top-0 rounded-sm"
              style={{
                left: `${(i * 37) % 100}%`,
                width: 5 + (i % 5),
                height: 3 + (i % 3),
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              }}
              initial={{ y: -24, opacity: 0, rotate: 0 }}
              animate={{
                y: 420,
                opacity: [0, 1, 1, 0],
                rotate: 180 + i * 40,
              }}
              transition={{
                duration: 2 + (i % 5) * 0.25,
                delay: 0.15 + (i % 8) * 0.08,
                ease: "easeIn",
              }}
            />
          ))
        : null}
    </div>
  );
}

function ReviewItem({
  index,
  answer,
  aiEnabled,
  attempt,
}: {
  index: number;
  answer: AttemptAnswer;
  aiEnabled: boolean;
  /** Toàn bộ attempt — dùng để build quizContext cho AI chat. */
  attempt: Attempt;
}) {
  const question = answer.question;
  const options = question?.options ?? [];
  const correctOption = options.find((o) => o.is_correct);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.4) }}
      className="kid-card space-y-4 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-display text-base font-bold text-slate-800">
          Câu {index + 1}. {question?.content ?? "Câu hỏi"}
        </p>
        <Badge
          className={cn(
            "shrink-0 gap-1",
            answer.is_correct
              ? "bg-emerald-100 text-emerald-700"
              : "bg-rose-100 text-rose-700"
          )}
        >
          {answer.is_correct ? (
            <CheckCircle2 className="size-3.5" />
          ) : (
            <XCircle className="size-3.5" />
          )}
          {answer.is_correct ? "Đúng" : "Sai"}
        </Badge>
      </div>

      {question?.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={question.image_url}
          alt="Hình minh họa"
          className="max-h-56 w-full rounded-2xl border border-slate-100 bg-slate-50 object-contain p-2"
        />
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => {
          const isSelected = option.id === answer.selected_option_id;
          const isCorrectOption = option.is_correct;
          return (
            <div
              key={option.id}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-medium",
                isCorrectOption
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : isSelected
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-slate-100 bg-slate-50 text-slate-500"
              )}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/70 text-xs font-bold">
                {option.label}
              </span>
              <span className="flex-1">{option.content}</span>
              {isCorrectOption ? (
                <CheckCircle2 className="size-4 shrink-0" />
              ) : isSelected ? (
                <XCircle className="size-4 shrink-0" />
              ) : null}
            </div>
          );
        })}
      </div>

      {!answer.selected_option_id ? (
        <p className="text-sm italic text-slate-400">Con chưa trả lời câu này.</p>
      ) : null}

      {question?.explanation ? (
        <div className="rounded-2xl bg-teal-50 px-4 py-3 text-sm text-teal-800">
          <span className="font-bold">Giải thích: </span>
          {question.explanation}
        </div>
      ) : null}

      {aiEnabled && question?.id && correctOption ? (
        <div className="flex justify-end">
          <AIExplainButton
            questionId={question.id}
            studentLabel={
              answer.selected_option_label as
                | "A"
                | "B"
                | "C"
                | "D"
                | null
            }
            isCorrect={answer.is_correct}
            quizContext={
              attempt.quiz && attempt.answers
                ? {
                    quizTitle: attempt.quiz.title,
                    subjectName: attempt.quiz.subject?.name,
                    questions: attempt.answers.map((a, idx) => ({
                      index: idx,
                      content: a.question?.content ?? "",
                      options: (a.question?.options ?? []).map((o) => ({
                        label: o.label as "A" | "B" | "C" | "D",
                        content: o.content,
                        isCorrect: o.is_correct,
                      })),
                    })),
                    currentQuestionIndex: index,
                  }
                : undefined
            }
          />
        </div>
      ) : null}
    </motion.div>
  );
}

export function ResultView({
  attempt,
  retryEligibility,
  nextQuiz,
}: {
  attempt: Attempt;
  retryEligibility?: {
    canRetryWrong: boolean;
    failCount: number;
    requiredFails: number;
  } | null;
  nextQuiz?: Pick<Quiz, "id" | "title" | "subject"> | null;
}) {
  const percent = scorePercent(attempt.score, attempt.max_score);
  const score10 = scoreOnTen(attempt.score, attempt.max_score);
  const score10Text = formatScore10Value(score10);
  const wrong = Math.max(0, attempt.total_questions - attempt.correct_count);
  const passPercent = attempt.quiz?.pass_percent ?? 70;
  const passScore10Text = formatScore10Value(percentToScore10(passPercent));
  const showScore = attempt.quiz?.show_score ?? true;
  const shuffleOnRetry = attempt.quiz?.shuffle_on_retry ?? true;
  const passed = attempt.passed ?? percent >= passPercent;
  const wrongAnswers = (attempt.answers ?? []).filter((a) => !a.is_correct);
  const ringColor = passed ? "#22C55E" : percent >= 50 ? "#F59E0B" : "#F43F5E";
  const soundEnabled = useQuizSession((s) => s.soundEnabled);
  const celebratedRef = useRef(false);

  const requiredFails =
    retryEligibility?.requiredFails ??
    attempt.quiz?.retry_wrong_after_fails ??
    3;
  const canRetryWrong =
    wrongAnswers.length > 0 &&
    (retryEligibility?.canRetryWrong ?? false);
  const failCount = retryEligibility?.failCount ?? 0;

  // TODO: bật lại khi sửa xong — flip thành `aiQuery.data === true` khi muốn show
  const aiEnabled = false;
  void isAIEnabled;
  void useQuery;

  const message = passed
    ? "Đạt rồi! Giỏi quá!"
    : attempt.is_retry_wrong
      ? "Chưa đạt, luyện thêm các câu sai nhé!"
      : canRetryWrong
        ? `Chưa đạt (cần ≥ ${passScore10Text} điểm), làm lại các câu sai nhé!`
        : `Chưa đạt (dưới ${passScore10Text} điểm) — hãy làm lại nhé!`;

  useEffect(() => {
    if (celebratedRef.current) return;
    celebratedRef.current = true;
    if (!soundEnabled) return;
    if (passed) playPassFanfare();
    else playEncourageTone();
  }, [passed, soundEnabled]);

  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-10">
      <div className="relative overflow-hidden rounded-3xl">
        <ConfettiBurst active big={passed} />
        <div
          className={cn(
            "kid-card relative space-y-6 p-6 text-center sm:p-8",
            passed && "ring-2 ring-emerald-300/80"
          )}
        >
          {passed ? (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 12 }}
              className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-200"
            >
              <Sparkles className="size-7" />
            </motion.div>
          ) : null}

          <div>
            <motion.p
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="font-display text-2xl font-bold text-slate-800 sm:text-3xl"
            >
              {message}
            </motion.p>
            <p className="mt-1 text-sm text-slate-500">{attempt.quiz?.title}</p>
            {attempt.is_retry_wrong ? (
              <Badge className="mt-2 border-0 bg-amber-100 text-amber-800">
                Bài làm lại câu sai
              </Badge>
            ) : null}
          </div>

          <Badge
            className={cn(
              "mx-auto gap-1 border-0 px-4 py-1.5 text-sm",
              passed ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
            )}
          >
            <Target className="size-4" />
            {passed ? "ĐẠT" : "CHƯA ĐẠT"}
            {showScore ? ` · cần ≥ ${passScore10Text}/10 điểm` : ""}
          </Badge>

          {showScore ? (
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 180, damping: 14 }}
              className="relative mx-auto flex size-40 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(${ringColor} ${percent * 3.6}deg, #e0f2fe ${percent * 3.6}deg)`,
              }}
            >
              {passed ? (
                <motion.div
                  className="pointer-events-none absolute inset-0 rounded-full"
                  initial={{ boxShadow: "0 0 0 0 rgba(34,197,94,0.45)" }}
                  animate={{
                    boxShadow: [
                      "0 0 0 0 rgba(34,197,94,0.45)",
                      "0 0 0 18px rgba(34,197,94,0)",
                      "0 0 0 0 rgba(34,197,94,0)",
                    ],
                  }}
                  transition={{ duration: 1.6, repeat: 2 }}
                />
              ) : null}
              <div className="flex size-32 flex-col items-center justify-center rounded-full bg-white shadow-inner">
                <Trophy className="size-6" style={{ color: ringColor }} />
                <span className="font-display text-3xl font-bold text-slate-800">
                  {score10Text}
                  <span className="text-base font-semibold text-slate-400">/10</span>
                </span>
                <span className="text-xs text-slate-500">
                  {attempt.correct_count}/{attempt.total_questions} câu đúng
                </span>
              </div>
            </motion.div>
          ) : (
            <div className="mx-auto max-w-xs rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
              Giáo viên đang ẩn điểm số cho bài này.
            </div>
          )}

          {passed ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <Volume2 className="size-4" />
              {soundEnabled
                ? "Chúc mừng đạt rồi!"
                : "Bật loa trên thanh trên để nghe nhạc chúc mừng lần sau"}
            </p>
          ) : shuffleOnRetry ? (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700">
              <Shuffle className="size-3.5" />
              Mỗi lần làm lại, câu hỏi và đáp án sẽ được đảo mới
            </p>
          ) : null}

          {showScore ? (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-emerald-50 p-3">
                <CheckCircle2 className="mx-auto size-5 text-emerald-500" />
                <p className="mt-1 font-display text-lg font-bold text-emerald-700">
                  {attempt.correct_count}
                </p>
                <p className="text-xs text-emerald-600">Câu đúng</p>
              </div>
              <div className="rounded-2xl bg-rose-50 p-3">
                <XCircle className="mx-auto size-5 text-rose-500" />
                <p className="mt-1 font-display text-lg font-bold text-rose-700">{wrong}</p>
                <p className="text-xs text-rose-600">Câu sai</p>
              </div>
              <div className="rounded-2xl bg-indigo-50 p-3 border border-indigo-100/60">
                <Clock className="mx-auto size-5 text-indigo-500" />
                <p className="mt-1 font-display text-lg font-bold text-indigo-700">
                  {formatDuration(attempt.duration_seconds)}
                </p>
                <p className="text-xs text-indigo-600">Thời gian</p>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-xs rounded-2xl border border-indigo-100/60 bg-indigo-50 p-3">
              <Clock className="mx-auto size-5 text-indigo-500" />
              <p className="mt-1 font-display text-lg font-bold text-indigo-700">
                {formatDuration(attempt.duration_seconds)}
              </p>
              <p className="text-xs text-indigo-600">Thời gian làm bài</p>
            </div>
          )}

          <div className="flex flex-col flex-wrap gap-3 sm:flex-row sm:justify-center">
            <PendingLink
              href="/"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "kid-btn gap-2 border-slate-200 hover:bg-slate-50"
              )}
            >
              <Home className="size-4" /> Về trang chủ
            </PendingLink>
            {passed && nextQuiz ? (
              <PendingLink
                href={`/quizzes/${nextQuiz.id}/play`}
                className="kid-btn inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-300/40 transition-transform hover:-translate-y-0.5 hover:from-emerald-600 hover:to-teal-700 hover:shadow-lg active:translate-y-0"
              >
                Đề tiếp theo: {nextQuiz.title} <ArrowRight className="size-4" />
              </PendingLink>
            ) : null}
            {wrongAnswers.length > 0 && canRetryWrong ? (
              <PendingLink
                href={`/quizzes/${attempt.quiz_id}/play?retryFrom=${attempt.id}`}
                className="kid-btn inline-flex items-center justify-center gap-2 bg-amber-500 text-white shadow-md shadow-amber-300/40 transition-transform hover:-translate-y-0.5 hover:bg-amber-600 hover:shadow-lg active:translate-y-0"
              >
                <RotateCcw className="size-4" /> Làm lại {wrongAnswers.length} câu sai
              </PendingLink>
            ) : null}
            <PendingLink
              href={`/quizzes/${attempt.quiz_id}/play`}
              className="kid-btn inline-flex items-center justify-center gap-2 bg-indigo-600 text-white shadow-md shadow-indigo-300/40 transition-transform hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-lg active:translate-y-0"
            >
              <RotateCcw className="size-4" /> Làm lại cả bài
            </PendingLink>
          </div>
          {!passed && nextQuiz ? (
            <p className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600">
              <Lock className="size-3.5 shrink-0 text-slate-400" />
              Đạt đề này để mở khóa đề tiếp theo:{" "}
              <strong>{nextQuiz.title}</strong>
            </p>
          ) : null}
          {!passed &&
          wrongAnswers.length > 0 &&
          !canRetryWrong &&
          requiredFails > 0 ? (
            <p className="text-sm text-amber-700">
              Làm lại câu sai mở sau {requiredFails} lần chưa đạt (hiện{" "}
              {failCount}/{requiredFails})
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-slate-800">
          <Sparkles className="size-5 text-indigo-600" /> Xem lại bài làm
        </h2>
        <p className="text-sm text-slate-500">
          Bài làm đã được lưu — giáo viên có thể xem tại mục Bài làm.
        </p>
        {(attempt.answers ?? []).map((answer, i) => (
          <ReviewItem
            key={answer.id}
            index={i}
            answer={answer}
            aiEnabled={aiEnabled}
            attempt={attempt}
          />
        ))}
      </div>
    </div>
  );
}
