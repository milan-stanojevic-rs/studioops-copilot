import type { Citation, CopilotRequest } from '@studioops/shared';
import { useRef, useState } from 'react';
import { streamCopilot } from './stream';

export interface Turn {
  question: string;
  answer: string;
  status: 'streaming' | 'done' | 'stopped' | 'error';
  activity: string | null;
  citations: Citation[];
  unverifiedIds: string[];
  error: string | null;
}

const MAX_HISTORY_TURNS = 6;

const activityFor = (tool: string) => (tool === 'get_title' ? 'Reading the title' : 'Searching titles');

function toMessages(turns: Turn[], question: string): CopilotRequest['messages'] {
  const history = turns
    .filter((t) => t.status === 'done' && t.answer.trim())
    .slice(-MAX_HISTORY_TURNS)
    .flatMap((t) => [
      { role: 'user' as const, content: t.question },
      { role: 'assistant' as const, content: t.answer.slice(0, 8_000) },
    ]);
  return [...history, { role: 'user', content: question }];
}

export function useCopilot() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const abort = useRef<AbortController | null>(null);
  const isStreaming = turns.at(-1)?.status === 'streaming';

  async function ask(question: string, titleId?: string) {
    if (isStreaming) return;
    const controller = new AbortController();
    abort.current = controller;
    const index = turns.length;
    const patch = (update: (turn: Turn) => Partial<Turn>) =>
      setTurns((all) => all.map((t, i) => (i === index ? { ...t, ...update(t) } : t)));

    setTurns((all) => [
      ...all,
      { question, answer: '', status: 'streaming', activity: null, citations: [], unverifiedIds: [], error: null },
    ]);

    try {
      let finished = false;
      for await (const { event, data } of streamCopilot({ messages: toMessages(turns, question), titleId }, controller.signal)) {
        if (event === 'tool') patch(() => ({ activity: activityFor(data.name) }));
        if (event === 'delta') patch((t) => ({ answer: t.answer + data.text, activity: null }));
        if (event === 'citations') patch(() => ({ citations: data.items, unverifiedIds: data.unverifiedIds }));
        if (event === 'done' || event === 'error') {
          finished = true;
          patch(() => (event === 'done' ? { status: 'done' } : { status: 'error', error: data.message }));
        }
      }
      if (!finished) throw new Error('The connection closed before the answer was complete');
    } catch (err) {
      if (controller.signal.aborted) patch(() => ({ status: 'stopped', activity: null }));
      else {
        const message = err instanceof TypeError ? 'The API is not responding' : (err as Error).message;
        patch(() => ({ status: 'error', activity: null, error: message }));
      }
    }
  }

  return {
    turns,
    isStreaming,
    ask,
    stop: () => abort.current?.abort(),
    clear: () => {
      abort.current?.abort();
      setTurns([]);
    },
  };
}
