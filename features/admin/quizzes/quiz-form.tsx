"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createQuiz,
  listQuizzes,
  listSubjects,
  updateQuiz,
} from "@/lib/repositories";
import { QUIZ_STATUS_LABELS } from "@/lib/constants";
import {
  formatScore10Value,
  percentToScore10,
  score10ToPercent,
} from "@/lib/utils/format";
import { quizSchema, type QuizValues } from "@/lib/validations/schemas";
import type { Quiz } from "@/types/database";

const NO_PREREQUISITE = "__none__";

function isDescendantQuiz(
  candidateId: string,
  currentQuizId: string,
  allQuizzes: Quiz[]
) {
  const map = new Map(
    allQuizzes.map((q) => [q.id, q.prerequisite_quiz_id ?? null])
  );
  const visited = new Set<string>([currentQuizId]);
  let cursor: string | null = candidateId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = map.get(cursor) ?? null;
  }
  return false;
}

export function QuizForm({
  quiz,
  onSaved,
}: {
  quiz?: Quiz;
  onSaved?: (quiz: Quiz) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isEdit = !!quiz;

  const { data: subjects } = useQuery({
    queryKey: ["subjects"],
    queryFn: () => listSubjects(),
  });

  const { data: allQuizzes } = useQuery({
    queryKey: ["quizzes", { subject: "all", status: "all" }],
    queryFn: () => listQuizzes(),
  });

  const prerequisiteOptions = useMemo(() => {
    const list = allQuizzes ?? [];
    return list.filter((q) => {
      if (!quiz) return true;
      if (q.id === quiz.id) return false;
      return !isDescendantQuiz(q.id, quiz.id, list);
    });
  }, [allQuizzes, quiz]);

  const form = useForm<QuizValues>({
    resolver: zodResolver(quizSchema),
    values: {
      title: quiz?.title ?? "",
      subject_id: quiz?.subject_id ?? "",
      description: quiz?.description ?? "",
      time_limit_seconds: quiz?.time_limit_seconds ?? null,
      min_duration_seconds: quiz?.min_duration_seconds ?? null,
      pass_percent: quiz?.pass_percent ?? 70,
      show_score: quiz?.show_score ?? true,
      retry_wrong_after_fails: quiz?.retry_wrong_after_fails ?? 3,
      auto_advance_on_answer: quiz?.auto_advance_on_answer ?? false,
      show_explanation_on_answer: quiz?.show_explanation_on_answer ?? false,
      shuffle_on_retry: quiz?.shuffle_on_retry ?? true,
      prerequisite_quiz_id: quiz?.prerequisite_quiz_id ?? null,
      sort_order: quiz?.sort_order ?? 0,
      status: quiz?.status ?? "draft",
    },
  });

  const watchedPassPercent = useWatch({
    control: form.control,
    name: "pass_percent",
  });

  const mutation = useMutation({
    mutationFn: (values: QuizValues) =>
      isEdit ? updateQuiz(quiz!.id, values) : createQuiz(values),
    onMutate: () =>
      toast.loading(isEdit ? "Đang lưu quiz..." : "Đang tạo quiz...", {
        id: "quiz-form",
      }),
    onSuccess: (result) => {
      toast.success(isEdit ? "Đã lưu thay đổi" : "Đã tạo quiz mới", {
        id: "quiz-form",
      });
      queryClient.invalidateQueries({ queryKey: ["quizzes"] });
      if (isEdit) queryClient.invalidateQueries({ queryKey: ["quiz", quiz!.id] });
      if (onSaved) {
        onSaved(result);
      } else if (isEdit) {
        router.push("/admin/quizzes");
      } else {
        // Quiz-first: go straight to builder to add questions
        router.push(`/admin/quizzes/${result.id}`);
      }
    },
    onError: (error: Error) =>
      toast.error(error.message || "Có lỗi xảy ra", { id: "quiz-form" }),
  });

  return (
    <form
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      className="kid-card space-y-5 p-6"
    >
      <div className="space-y-2">
        <Label htmlFor="quiz-title">Tên quiz</Label>
        <Input
          id="quiz-title"
          className="h-11 rounded-xl"
          placeholder="Ví dụ: Phép cộng lớp 2"
          {...form.register("title")}
        />
        {form.formState.errors.title ? (
          <p className="text-sm text-rose-500">{form.formState.errors.title.message}</p>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Môn học</Label>
          <Controller
            control={form.control}
            name="subject_id"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(v) => field.onChange(v ?? "")}
                items={
                  subjects?.map((subject) => ({
                    value: subject.id,
                    label: subject.name,
                  })) ?? []
                }
              >
                <SelectTrigger className="h-11 w-full rounded-xl">
                  <SelectValue placeholder="Chọn môn học" />
                </SelectTrigger>
                <SelectContent>
                  {subjects?.map((subject) => (
                    <SelectItem key={subject.id} value={subject.id}>
                      {subject.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {form.formState.errors.subject_id ? (
            <p className="text-sm text-rose-500">
              {form.formState.errors.subject_id.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label>Trạng thái</Label>
          <Controller
            control={form.control}
            name="status"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(v) => field.onChange(v ?? "")}
                items={Object.entries(QUIZ_STATUS_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              >
                <SelectTrigger className="h-11 w-full rounded-xl">
                  <SelectValue placeholder="Chọn trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(QUIZ_STATUS_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="quiz-description">Mô tả (tuỳ chọn)</Label>
        <Textarea
          id="quiz-description"
          className="min-h-24 rounded-xl"
          placeholder="Mô tả ngắn về nội dung quiz"
          {...form.register("description")}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="quiz-time-limit">
            Thời gian làm tối đa (phút, tuỳ chọn)
          </Label>
          <Controller
            control={form.control}
            name="time_limit_seconds"
            render={({ field }) => (
              <Input
                id="quiz-time-limit"
                type="number"
                min={1}
                className="h-11 rounded-xl"
                placeholder="Không giới hạn"
                value={field.value ? Math.round(field.value / 60) : ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  field.onChange(
                    raw.trim() === "" ? null : Math.round(Number(raw) * 60)
                  );
                }}
              />
            )}
          />
          <p className="text-xs text-slate-500">
            Hết giờ hệ thống tự động nộp bài. Để trống nếu không giới hạn.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="quiz-min-duration">
            Thời gian tối thiểu mới được nộp (phút, tuỳ chọn)
          </Label>
          <Controller
            control={form.control}
            name="min_duration_seconds"
            render={({ field }) => (
              <Input
                id="quiz-min-duration"
                type="number"
                min={1}
                className="h-11 rounded-xl"
                placeholder="Không bắt buộc"
                value={field.value ? Math.round(field.value / 60) : ""}
                onChange={(e) => {
                  const raw = e.target.value;
                  field.onChange(
                    raw.trim() === "" ? null : Math.round(Number(raw) * 60)
                  );
                }}
              />
            )}
          />
          <p className="text-xs text-slate-500">
            Học sinh phải làm tối thiểu X phút mới bấm được nút nộp bài.
          </p>
          {form.formState.errors.min_duration_seconds ? (
            <p className="text-sm text-rose-500">
              {form.formState.errors.min_duration_seconds.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="quiz-pass-percent">Điểm đạt (thang điểm 10)</Label>
          <Controller
            control={form.control}
            name="pass_percent"
            render={({ field }) => {
              const score10 = percentToScore10(field.value ?? 70);
              return (
                <Input
                  id="quiz-pass-percent"
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.5}
                  className="h-11 rounded-xl"
                  value={score10}
                  onChange={(e) => {
                    const num = Number(e.target.value);
                    if (Number.isNaN(num)) return;
                    const clamped = Math.min(10, Math.max(0.5, num));
                    field.onChange(score10ToPercent(clamped));
                  }}
                />
              );
            }}
          />
          <p className="text-xs text-slate-500">
            Mặc định <strong>7/10</strong> (= 70%). Dưới{" "}
            {formatScore10Value(percentToScore10(watchedPassPercent ?? 70))}{" "}
            điểm học sinh phải làm lại.
          </p>
          {form.formState.errors.pass_percent ? (
            <p className="text-sm text-rose-500">
              {form.formState.errors.pass_percent.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="quiz-retry-after-fails">
            Mở làm lại câu sai sau (lần không đạt)
          </Label>
          <Input
            id="quiz-retry-after-fails"
            type="number"
            min={0}
            max={100}
            className="h-11 rounded-xl"
            {...form.register("retry_wrong_after_fails", {
              valueAsNumber: true,
            })}
          />
          <p className="text-xs text-slate-500">
            Học sinh phải làm bài đầy đủ không đạt đủ số lần này mới được làm
            lại các câu sai. 0 = tắt tính năng (mặc định 3).
          </p>
          {form.formState.errors.retry_wrong_after_fails ? (
            <p className="text-sm text-rose-500">
              {form.formState.errors.retry_wrong_after_fails.message}
            </p>
          ) : null}
        </div>
      </div>

      {/* Thứ tự & Liên kết đề (Linking setting) */}
      <div className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-indigo-800">
          <Link2 className="size-4" />
          <span>Thứ tự &amp; Liên kết đề (Làm theo thứ tự)</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="quiz-sort-order">Thứ tự hiển thị</Label>
            <Input
              id="quiz-sort-order"
              type="number"
              min={0}
              className="h-11 rounded-xl bg-white"
              {...form.register("sort_order", { valueAsNumber: true })}
            />
            <p className="text-xs text-slate-500">
              Số nhỏ hơn hiện trước (VD: 1, 2, 3...).
            </p>
            {form.formState.errors.sort_order ? (
              <p className="text-sm text-rose-500">
                {form.formState.errors.sort_order.message}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label>Đề tiên quyết cần đạt trước (tuỳ chọn)</Label>
            <Controller
              control={form.control}
              name="prerequisite_quiz_id"
              render={({ field }) => (
                <Select
                  value={field.value ?? NO_PREREQUISITE}
                  onValueChange={(v) =>
                    field.onChange(!v || v === NO_PREREQUISITE ? null : v)
                  }
                  items={[
                    { value: NO_PREREQUISITE, label: "Không yêu cầu (mở sẵn)" },
                    ...prerequisiteOptions.map((q) => ({
                      value: q.id,
                      label: `${q.sort_order ? `#${q.sort_order} · ` : ""}${q.title}${q.subject ? ` (${q.subject.name})` : ""}`,
                    })),
                  ]}
                >
                  <SelectTrigger className="h-11 w-full rounded-xl bg-white">
                    <SelectValue placeholder="Không yêu cầu (mở sẵn)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_PREREQUISITE}>
                      Không yêu cầu (mở sẵn)
                    </SelectItem>
                    {prerequisiteOptions.map((q) => (
                      <SelectItem key={q.id} value={q.id}>
                        {q.sort_order ? `#${q.sort_order} · ` : ""}
                        {q.title}
                        {q.subject ? ` (${q.subject.name})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-xs text-slate-500">
              Học sinh phải làm đạt đề tiên quyết này mới mở khóa và chuyển sang
              được đề hiện tại.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-teal-100 bg-teal-50/50 p-4">
        <p className="text-sm font-bold text-teal-800">Tuỳ chọn khi làm bài</p>
        <Controller
          control={form.control}
          name="show_score"
          render={({ field }) => (
            <div className="flex items-start justify-between gap-4 rounded-xl bg-white px-4 py-3">
              <div className="min-w-0">
                <Label htmlFor="quiz-show-score" className="text-slate-800">
                  Hiển thị điểm (thang điểm 10)
                </Label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Hiển thị số điểm quy đổi thang 10 cho học sinh ở trang kết quả
                  và trang chủ.
                </p>
              </div>
              <Switch
                id="quiz-show-score"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="shuffle_on_retry"
          render={({ field }) => (
            <div className="flex items-start justify-between gap-4 rounded-xl bg-white px-4 py-3">
              <div className="min-w-0">
                <Label htmlFor="quiz-shuffle-retry" className="text-slate-800">
                  Đảo câu hỏi &amp; đáp án mỗi lần làm lại
                </Label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Khi học sinh làm lại (lần 2 trở đi hoặc làm lại câu sai), thứ
                  tự câu hỏi và đáp án đều được đảo ngẫu nhiên.
                </p>
              </div>
              <Switch
                id="quiz-shuffle-retry"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="auto_advance_on_answer"
          render={({ field }) => (
            <div className="flex items-start justify-between gap-4 rounded-xl bg-white px-4 py-3">
              <div className="min-w-0">
                <Label htmlFor="quiz-auto-advance" className="text-slate-800">
                  Tự chuyển câu tiếp theo
                </Label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sau khi chọn đáp án, tự sang câu kế (mặc định tắt).
                </p>
              </div>
              <Switch
                id="quiz-auto-advance"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="show_explanation_on_answer"
          render={({ field }) => (
            <div className="flex items-start justify-between gap-4 rounded-xl bg-white px-4 py-3">
              <div className="min-w-0">
                <Label htmlFor="quiz-show-explain" className="text-slate-800">
                  Hiện giải thích ngay khi chọn
                </Label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Hiện đúng/sai và phần giải thích ngay sau khi chọn đáp án.
                </p>
              </div>
              <Switch
                id="quiz-show-explain"
                checked={field.value}
                onCheckedChange={field.onChange}
              />
            </div>
          )}
        />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button
          type="submit"
          disabled={mutation.isPending}
          className="kid-btn gap-2 bg-teal-500 hover:bg-teal-600"
        >
          {mutation.isPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <>
              <Save className="size-4" />
              {isEdit ? "Lưu thay đổi" : "Tạo & thêm câu hỏi"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
