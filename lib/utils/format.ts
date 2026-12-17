import { formatDistanceToNow } from "date-fns";
import { vi } from "date-fns/locale";

export function formatDuration(seconds: number | null | undefined) {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m <= 0) return `${s} giây`;
  return `${m} phút ${s.toString().padStart(2, "0")} giây`;
}

export function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function relativeTime(date: string | null | undefined) {
  if (!date) return "—";
  return formatDistanceToNow(new Date(date), { addSuffix: true, locale: vi });
}

export function scorePercent(score: number, max: number) {
  if (!max) return 0;
  return Math.round((score / max) * 100);
}

/** Quy đổi điểm về thang điểm 10 (làm tròn 1 chữ số thập phân). */
export function scoreOnTen(score: number, max: number) {
  if (!max) return 0;
  return Math.round((score / max) * 100) / 10;
}

/** Format số điểm thang 10 gọn gàng (VD: 7 → "7", 7.5 → "7.5"). */
export function formatScore10Value(value: number) {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Format điểm bài làm theo thang 10 (VD: "7.5/10"). */
export function formatScore10(score: number, max: number) {
  return `${formatScore10Value(scoreOnTen(score, max))}/10`;
}

/** Quy đổi pass_percent (1..100) sang điểm thang 10 (VD: 70 → 7, 85 → 8.5). */
export function percentToScore10(percent: number) {
  return Math.round(percent) / 10;
}

/** Quy đổi điểm thang 10 (0.5..10) sang pass_percent (5..100). */
export function score10ToPercent(score10: number) {
  return Math.round(score10 * 10);
}
