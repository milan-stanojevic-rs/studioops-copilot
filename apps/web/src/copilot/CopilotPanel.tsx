import { ArrowUp, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { Link } from 'react-router';
import remarkGfm from 'remark-gfm';
import { Button, ReadinessBadge } from '../components/ui';
import type { Turn, useCopilot } from './useCopilot';

const linkIds = (text: string, unverified: string[]) =>
  text.replace(/\bTTL-\d+\b/g, (id) => (unverified.includes(id) ? id : `[${id}](/titles/${id})`));

function Answer({ turn }: { turn: Turn }) {
  return (
    <div className="space-y-3">
      <p className="ml-8 rounded-lg bg-accent-wash px-3 py-2 text-sm">{turn.question}</p>
      {turn.answer && (
        <div className="markdown">
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ href, children }) =>
                href?.startsWith('/') ? <Link to={href}>{children}</Link> : <a href={href} rel="noreferrer">{children}</a>,
              img: () => null,
            }}
          >
            {linkIds(turn.answer, turn.unverifiedIds)}
          </Markdown>
        </div>
      )}
      {turn.status === 'streaming' && !turn.answer && (
        <p className="animate-pulse text-sm text-soft">{turn.activity ?? 'Thinking'}…</p>
      )}
      {turn.status === 'stopped' && <p className="text-sm text-soft">Stopped.</p>}
      {turn.error && <p className="rounded bg-blocked-wash p-3 text-sm text-blocked">{turn.error}. Ask again to retry.</p>}
      {turn.unverifiedIds.length > 0 && (
        <p className="rounded bg-review-wash p-3 text-sm text-review">
          Not found in the database: {turn.unverifiedIds.join(', ')}. Do not rely on {turn.unverifiedIds.length === 1 ? 'this ID' : 'these IDs'}.
        </p>
      )}
      {turn.citations.length > 0 && (
        <div className="border-t border-line pt-3">
          <h3 className="text-xs font-semibold text-soft">Checked against the database</h3>
          <ul className="mt-2 space-y-1.5">
            {turn.citations.map((c) => (
              <li key={c.titleId} className="flex items-center justify-between gap-2 text-sm">
                <Link to={`/titles/${c.titleId}`} className="min-w-0 truncate font-medium hover:text-accent hover:underline">
                  {c.title}
                </Link>
                <ReadinessBadge status={c.readiness} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function CopilotPanel({
  copilot,
  titleId,
  isDemo,
  onClose,
}: {
  copilot: ReturnType<typeof useCopilot>;
  titleId?: string;
  isDemo: boolean;
  onClose: () => void;
}) {
  const { turns, isStreaming, ask, stop, clear } = copilot;
  const [question, setQuestion] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (follow.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [turns]);

  const suggestions = [
    ...(titleId ? ['Why is this title in this state?', 'Generate a launch checklist for this title'] : []),
    'Which Q1 titles are blocked on localization and why?',
    'Generate a launch readiness checklist for our upcoming Poland and Germany releases',
  ];

  function submit(text: string) {
    if (!text.trim() || isStreaming) return;
    follow.current = true;
    setQuestion('');
    void ask(text.trim(), titleId);
  }

  return (
    <aside aria-label="Copilot" className="flex h-full flex-col border-l border-line bg-white" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        <div className="mr-auto">
          <h2 className="font-semibold">Copilot</h2>
          {titleId && <p className="text-xs text-soft">Looking at {titleId}</p>}
        </div>
        {turns.length > 0 && <Button onClick={clear} disabled={isStreaming}>Clear</Button>}
        <button type="button" aria-label="Close copilot" onClick={onClose} className="grid size-9 place-items-center rounded hover:bg-page">
          <X size={18} aria-hidden />
        </button>
      </header>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 space-y-6 overflow-y-auto p-4"
      >
        {turns.length === 0 ? (
          <div>
            <p className="text-sm text-soft">
              Ask about launches, blockers and readiness. Answers use the current database.
              {isDemo && ' In Demo Mode they come from rules, not from Claude.'}
            </p>
            <ul className="mt-4 space-y-2">
              {suggestions.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => submit(s)} className="w-full rounded border border-line px-3 py-2 text-left text-sm hover:border-accent hover:text-accent">
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          turns.map((turn, i) => <Answer key={i} turn={turn} />)
        )}
      </div>

      <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); submit(question); }}>
        <textarea
          ref={input}
          rows={2}
          maxLength={2_000}
          aria-label="Ask the copilot"
          placeholder="Ask about your titles"
          className="field resize-none"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit(question);
            }
          }}
        />
        {isStreaming ? (
          <Button aria-label="Stop answering" onClick={stop}><Square size={15} aria-hidden /></Button>
        ) : (
          <Button type="submit" variant="primary" aria-label="Send question" disabled={!question.trim()}><ArrowUp size={16} aria-hidden /></Button>
        )}
      </form>
    </aside>
  );
}
