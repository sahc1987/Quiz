import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import type { Quiz } from '../types';

// Local types augmented with a stable React key (never sent to the backend).
interface KeyedOption { _key: string; text: string; is_correct: boolean }
interface KeyedQuestion { _key: string; text: string; options: KeyedOption[] }

let _keySeq = 0;
const nextKey = () => `k${++_keySeq}`;

function makeOption(text = '', is_correct = false): KeyedOption {
  return { _key: nextKey(), text, is_correct };
}

function makeQuestion(): KeyedQuestion {
  return { _key: nextKey(), text: '', options: [makeOption(), makeOption()] };
}

export default function QuizEditorPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState('General');
  // Time limit shown to the admin in minutes; 0 = no limit.
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(0);
  const [isPublished, setIsPublished] = useState(true);
  const [questions, setQuestions] = useState<KeyedQuestion[]>([makeQuestion()]);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editing) return;
    api<{ quiz: Quiz }>(`/api/quizzes/${id}`)
      .then((res) => {
        const q = res.quiz;
        setTitle(q.title);
        setDescription(q.description ?? '');
        setTopic(q.topic ?? 'General');
        setTimeLimitMinutes(Math.round((q.time_limit_seconds ?? 0) / 60));
        setIsPublished(q.is_published);
        setQuestions(
          q.questions.map((qq) => ({
            _key: nextKey(),
            text: qq.text,
            options: qq.options.map((o) => ({
              _key: nextKey(),
              text: o.text,
              is_correct: !!o.is_correct,
            })),
          }))
        );
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [editing, id]);

  // --- question/option mutators ---
  function updateQuestion(qi: number, patch: Partial<KeyedQuestion>) {
    setQuestions((qs) => qs.map((q, i) => (i === qi ? { ...q, ...patch } : q)));
  }
  function addQuestion() {
    setQuestions((qs) => [...qs, makeQuestion()]);
  }
  function removeQuestion(qi: number) {
    setQuestions((qs) => qs.filter((_, i) => i !== qi));
  }
  function updateOption(qi: number, oi: number, patch: Partial<KeyedOption>) {
    setQuestions((qs) =>
      qs.map((q, i) =>
        i === qi
          ? { ...q, options: q.options.map((o, j) => (j === oi ? { ...o, ...patch } : o)) }
          : q
      )
    );
  }
  function addOption(qi: number) {
    setQuestions((qs) =>
      qs.map((q, i) =>
        i === qi ? { ...q, options: [...q.options, makeOption()] } : q
      )
    );
  }
  function removeOption(qi: number, oi: number) {
    setQuestions((qs) =>
      qs.map((q, i) =>
        i === qi ? { ...q, options: q.options.filter((_, j) => j !== oi) } : q
      )
    );
  }

  async function save() {
    setError('');
    // Client-side validation mirrors the backend.
    if (!title.trim()) return setError('Title is required.');
    for (const [qi, q] of questions.entries()) {
      if (!q.text.trim()) return setError(`Question ${qi + 1} needs text.`);
      if (q.options.length < 2)
        return setError(`Question ${qi + 1} needs at least 2 options.`);
      if (q.options.some((o) => !o.text.trim()))
        return setError(`Question ${qi + 1} has an empty option.`);
      if (!q.options.some((o) => o.is_correct))
        return setError(`Question ${qi + 1} needs at least one correct answer.`);
    }

    setSaving(true);
    try {
      // Strip the _key fields before sending — backend doesn't need them.
      const body = {
        title,
        description,
        topic,
        time_limit_seconds: Math.max(0, Math.round(timeLimitMinutes)) * 60,
        is_published: isPublished,
        questions: questions.map(({ _key: _qk, ...q }) => ({
          ...q,
          options: q.options.map(({ _key: _ok, ...o }) => o),
        })),
      };
      if (editing) {
        await api(`/api/quizzes/${id}`, { method: 'PUT', body });
      } else {
        await api('/api/quizzes', { method: 'POST', body });
      }
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-slate-500">Loading…</p>;

  return (
    <div>
      <h1 className="page-title mb-6">
        {editing ? '✏️ Edit quiz' : '✨ New quiz'}
      </h1>

      <div className="card mb-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="quiz-title" className="label">Title</label>
            <input
              id="quiz-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. JavaScript Basics"
            />
          </div>
          <div>
            <label htmlFor="quiz-topic" className="label">Topic</label>
            <input
              id="quiz-topic"
              className="input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Programming"
              list="topic-suggestions"
            />
            <datalist id="topic-suggestions">
              <option value="General" />
              <option value="Programming" />
              <option value="Geography" />
              <option value="Science" />
              <option value="History" />
              <option value="Art" />
            </datalist>
            <p className="mt-1 text-xs text-slate-400">
              Quizzes are grouped by topic on the home page.
            </p>
          </div>
        </div>
        <div className="sm:w-1/2">
          <label htmlFor="quiz-time-limit" className="label">Time limit (minutes)</label>
          <input
            id="quiz-time-limit"
            className="input"
            type="number"
            min={0}
            value={timeLimitMinutes}
            onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
            placeholder="0"
          />
          <p className="mt-1 text-xs text-slate-400">
            0 = no limit. A countdown auto-submits the quiz when it reaches zero.
          </p>
        </div>
        <div>
          <label htmlFor="quiz-description" className="label">Description</label>
          <textarea
            id="quiz-description"
            className="input"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional short description"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand-600"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
          />
          Published (visible to users)
        </label>
      </div>

      <div className="space-y-5">
        {questions.map((q, qi) => (
          <div key={q._key} className="card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-slate-800">
                <span className="index-chip bg-gradient-to-br from-brand-500 to-accent-500 text-white">
                  {qi + 1}
                </span>
                Question {qi + 1}
              </h3>
              {questions.length > 1 && (
                <button
                  type="button"
                  className="text-sm font-bold text-rose-500 hover:underline"
                  onClick={() => removeQuestion(qi)}
                >
                  Remove
                </button>
              )}
            </div>

            <input
              className="input mb-3"
              value={q.text}
              onChange={(e) => updateQuestion(qi, { text: e.target.value })}
              placeholder="Question text"
            />

            <p className="mb-2 text-xs font-semibold text-slate-400">
              ✓ Tick every correct answer (multiple allowed).
            </p>

            <div className="space-y-2">
              {q.options.map((o, oi) => (
                <div
                  key={o._key}
                  className={`flex items-center gap-2 rounded-xl border-2 p-1.5 transition-colors ${
                    o.is_correct
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : 'border-transparent'
                  }`}
                >
                  <span className="index-chip bg-slate-100 text-slate-500">
                    {String.fromCharCode(65 + oi)}
                  </span>
                  <input
                    className="input border-slate-200"
                    value={o.text}
                    onChange={(e) => updateOption(qi, oi, { text: e.target.value })}
                    placeholder={`Option ${oi + 1}`}
                  />
                  <label
                    className={`select-card flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                      o.is_correct
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                    }`}
                    title="Mark as correct"
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={o.is_correct}
                      onChange={(e) =>
                        updateOption(qi, oi, { is_correct: e.target.checked })
                      }
                    />
                    {o.is_correct ? '✓ Correct' : 'Correct?'}
                  </label>
                  {q.options.length > 2 && (
                    <button
                      type="button"
                      className="px-2 text-slate-400 hover:text-rose-500"
                      onClick={() => removeOption(qi, oi)}
                      title="Remove option"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              className="mt-3 text-sm font-medium text-brand-600 hover:underline"
              onClick={() => addOption(qi)}
            >
              + Add option
            </button>
          </div>
        ))}
      </div>

      <button type="button" className="btn-secondary mt-5" onClick={addQuestion}>
        + Add question
      </button>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        <button type="button" className="btn-primary" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Create quiz'}
        </button>
        <button type="button" className="btn-secondary" onClick={() => navigate('/admin')}>
          Cancel
        </button>
      </div>
    </div>
  );
}
