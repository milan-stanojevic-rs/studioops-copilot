import type { CopilotEvent } from '@studioops/shared';
import { expect, it } from 'vitest';
import { readEvents } from '../src/copilot/stream';

it('reads events whatever the chunk boundaries, including inside a character', async () => {
  const bytes = new TextEncoder().encode(
    'event: delta\ndata: {"text":"Gdańsk\\n\\nTTL-1002"}\n\nevent: done\ndata: {"stopReason":"end_turn"}\n\n',
  );
  for (const size of [1, 7, bytes.length]) {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
        controller.close();
      },
    });
    const events: CopilotEvent[] = [];
    for await (const event of readEvents(body)) events.push(event);
    expect(events).toEqual([
      { event: 'delta', data: { text: 'Gdańsk\n\nTTL-1002' } },
      { event: 'done', data: { stopReason: 'end_turn' } },
    ]);
  }
});
