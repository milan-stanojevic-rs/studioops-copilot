import { CopilotEvent, type CopilotRequest } from '@studioops/shared';
import { requestHeaders, toRequestError } from '../api/client';

export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<CopilotEvent> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value;
    const frames = buffer.split('\n\n');
    buffer = frames.pop()!;
    for (const frame of frames) {
      const event = frame.match(/^event: (.*)$/m)?.[1];
      const data = frame.match(/^data: (.*)$/m)?.[1];
      if (event && data) yield CopilotEvent.parse({ event, data: JSON.parse(data) });
    }
  }
}

export async function* streamCopilot(request: CopilotRequest, signal: AbortSignal) {
  const res = await fetch('/api/copilot/stream', {
    method: 'POST',
    headers: requestHeaders(true),
    body: JSON.stringify(request),
    signal,
  });
  if (!res.ok || !res.body) throw await toRequestError(res);
  yield* readEvents(res.body);
}
