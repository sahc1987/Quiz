import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import type { Quiz, SubmitResult } from '../types';

// Wall-clock reference for the countdown — stored in a ref so the timer
// effect doesn't need quiz in its dependency array.
interface TimerState { startedAtMs: number; limitSeconds: number }

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function TakeQuizPage() {
  const { id } = useParams();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // questionId -> set of selected optionIds
  const [answers, setAnswers] = useState<Record<number, Set<number>>>({});
  // questionIds that have been confirmed (locked, can't be changed)
  const [locked, setLocked] = useState<Set<number>>(new Set());
  // index of the question currently being answered (forward-only)
  const [current, setCurrent] = useState(0);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Countdown: seconds remaining (null = quiz has no time limit).
  const [remaining, setRemaining] = useState<number | null>(null);
  const autoSubmittedRef = useRef(false);
  // Wall-clock anchor for drift-free countdown. Stored in a ref to keep
  // the timer effect dependency array stable.
  const timerRef = useRef<TimerState | null>(null);

  function startTimer(limitSeconds: number) {
    timerRef.current = { startedAtMs: Date.now(), limitSeconds };
    setRemaining(limitSeconds);
  }

  useEffect(() => {
    api<{ quiz: Quiz }>(`/api/quizzes/${id}`)
      .then((res) => {
        setQuiz(res.quiz);
        // Tell the server this attempt has started (creates the session that
        // enforces the time limit on submit). Fire-and-forget — a failure here
        // doesn't block the UI; the backend rejects the submit if no session exists.
        api(`/api/quizzes/${res.quiz.id}/start`, { method: 'POST' }).catch(() => {});
        if (res.quiz.time_limit_seconds > 0) {
          startTimer(res.quiz.time_limit_seconds);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const resultByQuestion = useMemo(() => {
    const map: Record<number, SubmitResult['results'][number]> = {};
    result?.results.forEach((r) => (map[r.questionId] = r));
    return map;
  }, [result]);

  function toggle(questionId: number, optionId: number) {
    // Only the current, not-yet-locked question can be edited.
    if (result || locked.has(questionId)) return;
    setError(''); // dismiss the "select at least one" message as soon as the user acts
    setAnswers((prev) => {
      const next = new Set(prev[questionId] ?? []);
      if (next.has(optionId)) next.delete(optionId);
      else next.add(optionId);
      return { ...prev, [questionId]: next };
    });
  }

  function confirmCurrent() {
    if (!quiz) return;
    const q = quiz.questions[current];
    if (!q) return;
    if (!answers[q.id] || answers[q.id].size === 0) {
      setError('Select at least one answer to continue.');
      return;
    }
    setError('');
    setLocked((prev) => new Set(prev).add(q.id));
    setCurrent((c) => c + 1); // move forward — no going back
  }

  function restart() {
    setResult(null);
    setAnswers({});
    setLocked(new Set());
    setCurrent(0);
    setError('');
    autoSubmittedRef.current = false;
    if (quiz && quiz.time_limit_seconds > 0) {
      // Reset the server-side session clock before restarting the countdown.
      api(`/api/quizzes/${quiz.id}/start`, { method: 'POST' }).catch(() => {});
      startTimer(quiz.time_limit_seconds);
    }
  }

  async function submit() {
    if (!quiz) return;
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        answers: Object.fromEntries(
          Object.entries(answers).map(([qid, set]) => [qid, [...set]])
        ),
      };
      const res = await api<SubmitResult>(`/api/quizzes/${quiz.id}/submit`, {
        method: 'POST',
        body: payload,
      });
      setResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  }

  // Countdown tick + auto-submit when time runs out.
  // Remaining is recomputed from the wall clock each tick so that browser
  // throttling (background tabs, battery-saver mode) can't cause drift.
  // A steady interval (not one timeout per render): a tick that computes the
  // same whole second doesn't re-render, so a per-render timeout would stall.
  const timerRunning = remaining !== null && !result;
  useEffect(() => {
    if (!timerRunning) return;
    const t = setInterval(() => {
      if (!timerRef.current) return;
      const elapsed = Math.floor((Date.now() - timerRef.current.startedAtMs) / 1000);
      setRemaining(Math.max(0, timerRef.current.limitSeconds - elapsed));
    }, 500); // poll at 500 ms so we never skip past 0
    return () => clearInterval(t);
  }, [timerRunning]);

  useEffect(() => {
    if (remaining === null || remaining > 0 || result || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, result]);

  if (loading) return <p className="text-slate-500">Loading quiz…</p>;
  if (error && !quiz) return <p className="text-red-600">{error}</p>;
  if (!quiz) return null;

  const total = quiz.questions.length;
  const answeredCount = locked.size;
  const allAnswered = answeredCount === total;
  const currentQuestion = current < total ? quiz.questions[current] : null;

  return (
    <div>
      <Link to="/" className="text-sm text-brand-600 hover:underline">
        ← Back to dashboard
      </Link>

      <div className="mt-2 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{quiz.title}</h1>
          {quiz.description && <p className="text-slate-500">{quiz.description}</p>}
        </div>
        {remaining !== null && !result && (
          <div
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 font-mono text-lg font-bold tabular-nums ${
              remaining <= 10
                ? 'animate-pulse bg-red-100 text-red-700'
                : remaining <= 30
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-slate-100 text-slate-700'
            }`}
            title="Time remaining — the quiz submits automatically at 0:00"
          >
            <span aria-hidden>⏱</span>
            {formatTime(remaining)}
          </div>
        )}
      </div>

      {remaining !== null && !result && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full transition-all duration-1000 ease-linear ${
              remaining <= 10 ? 'bg-red-500' : remaining <= 30 ? 'bg-amber-500' : 'bg-brand-500'
            }`}
            style={{
              width: `${(remaining / Math.max(quiz.time_limit_seconds, 1)) * 100}%`,
            }}
          />
        </div>
      )}

      {/* ---------- RESULTS VIEW (after submit) ---------- */}
      {result && (
        <>
          {autoSubmittedRef.current && (
            <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-700">
              ⏱ Time's up — your quiz was submitted automatically.
            </div>
          )}
          <div className="card mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-semibold text-slate-800">
                You scored {result.score} / {result.total}
              </p>
              <div className="flex items-center gap-4 text-sm font-medium">
                <span className="flex items-center gap-1.5 text-green-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-green-500" />
                  {result.score} right
                </span>
                <span className="flex items-center gap-1.5 text-red-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                  {result.total - result.score} wrong
                </span>
              </div>
            </div>

            {/* Status bar: green proportion = correct, red = incorrect */}
            <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-green-500 transition-all"
                style={{ width: `${(result.score / Math.max(result.total, 1)) * 100}%` }}
              />
              <div
                className="h-full bg-red-500 transition-all"
                style={{
                  width: `${((result.total - result.score) / Math.max(result.total, 1)) * 100}%`,
                }}
              />
            </div>

            <p className="mt-2 text-sm text-slate-500">
              {Math.round((result.score / Math.max(result.total, 1)) * 100)}% correct.
              Review your answers below.
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {quiz.questions.map((q, qi) => {
              const r = resultByQuestion[q.id];
              const correctSet = new Set(r?.correctOptionIds ?? []);
              return (
                <div key={q.id} className="card">
                  <div className="mb-3 flex items-start gap-2">
                    <span className="font-bold text-slate-400">{qi + 1}.</span>
                    <p className="font-medium text-slate-900">{q.text}</p>
                    {r && (
                      <span
                        className={`ml-auto rounded px-2 py-0.5 text-xs font-medium ${
                          r.correct
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {r.correct ? 'Correct' : 'Incorrect'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    {q.options.map((o) => {
                      const selected = answers[q.id]?.has(o.id) ?? false;
                      const isCorrect = correctSet.has(o.id);
                      let stateClass = 'border-slate-200';
                      if (isCorrect) stateClass = 'border-green-300 bg-green-50';
                      else if (selected) stateClass = 'border-red-300 bg-red-50';
                      return (
                        <div
                          key={o.id}
                          className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${stateClass}`}
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-brand-600"
                            checked={selected}
                            disabled
                            readOnly
                          />
                          <span className="flex-1">{o.text}</span>
                          {isCorrect && (
                            <span className="text-xs font-medium text-green-700">✓ correct</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex gap-3">
            <Link to="/" className="btn-primary">
              Back to quizzes
            </Link>
            <button className="btn-secondary" onClick={restart}>
              Retake
            </button>
          </div>
        </>
      )}

      {/* ---------- ANSWERING VIEW (forward-only stepper) ---------- */}
      {!result && (
        <>
          {/* Progress */}
          <div className="mt-5">
            <div className="mb-1 flex items-center justify-between text-sm text-slate-500">
              <span>
                {allAnswered
                  ? 'All questions answered'
                  : `Question ${current + 1} of ${total}`}
              </span>
              <span>
                {answeredCount} / {total} answered
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-brand-500 transition-all"
                style={{ width: `${(answeredCount / Math.max(total, 1)) * 100}%` }}
              />
            </div>
            {/* Step dots */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {quiz.questions.map((q, i) => {
                const done = locked.has(q.id);
                const isCurrent = i === current && !allAnswered;
                return (
                  <span
                    key={q.id}
                    title={done ? 'Answered (locked)' : isCurrent ? 'Current' : 'Upcoming'}
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                      done
                        ? 'bg-green-100 text-green-700'
                        : isCurrent
                          ? 'bg-brand-600 text-white'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {done ? '✓' : i + 1}
                  </span>
                );
              })}
            </div>
          </div>

          {currentQuestion && (
            <div className="card mt-5 animate-pop">
              <div className="mb-1 flex items-start gap-3">
                <span className="index-chip bg-gradient-to-br from-brand-500 to-accent-500 text-white">
                  {current + 1}
                </span>
                <p className="pt-0.5 text-lg font-bold text-slate-900">
                  {currentQuestion.text}
                </p>
              </div>
              <p className="mb-4 ml-10 text-xs font-semibold text-slate-400">
                Select all that apply — once you confirm, you can't go back.
              </p>

              <div className="space-y-2.5">
                {currentQuestion.options.map((o, oi) => {
                  const selected = answers[currentQuestion.id]?.has(o.id) ?? false;
                  return (
                    <label
                      key={o.id}
                      className={`select-card flex items-center gap-3 rounded-2xl border-2 px-4 py-3 font-semibold ${
                        selected
                          ? 'border-brand-400 bg-brand-50 shadow-pop'
                          : 'border-slate-200 bg-white hover:border-brand-200 hover:bg-brand-50/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={selected}
                        onChange={() => toggle(currentQuestion.id, o.id)}
                      />
                      <span
                        className={`index-chip ${
                          selected
                            ? 'bg-gradient-to-br from-brand-500 to-accent-500 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {selected ? '✓' : String.fromCharCode(65 + oi)}
                      </span>
                      <span className="flex-1 text-slate-700">{o.text}</span>
                    </label>
                  );
                })}
              </div>

              {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

              <div className="mt-4">
                <button className="btn-primary" onClick={confirmCurrent}>
                  {current + 1 === total ? 'Confirm & finish' : 'Confirm & continue'}
                </button>
              </div>
            </div>
          )}

          {allAnswered && (
            <div className="card mt-5 text-center">
              <p className="font-medium text-slate-800">
                You've answered every question.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Submit to see your score and review the correct answers.
              </p>
              {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
              <button
                className="btn-primary mt-4"
                onClick={submit}
                disabled={submitting}
              >
                {submitting ? 'Submitting…' : 'Submit quiz'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
