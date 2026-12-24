import type { ApiErrorState, Color, ReasoningEffort } from '../game/types';

export interface StreamMoveRequest {
  baseUrl: string;
  apiKey: string;
  model: string;
  effort: ReasoningEffort;
  maxOutputTokens: number | null;
  fen: string;
  moveHistory: string[];
  color: Color;
  signal?: AbortSignal;
  onThoughtChunk?: (accumulatedThoughts: string, delta: string) => void;
}

export interface StreamMoveResponse {
  ok: true;
  rawMove: string;
  thoughts: string | null;
  durationMs: number;
}

export interface StreamMoveError {
  ok: false;
  error: ApiErrorState;
  status?: number;
}

export async function requestLlmMoveStream(
  req: StreamMoveRequest
): Promise<StreamMoveResponse | StreamMoveError> {
  const startedAt = Date.now();

  let res: Response;
  try {
    res = await fetch('/api/llm/move-stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
      },
      body: JSON.stringify({
        baseUrl: req.baseUrl,
        apiKey: req.apiKey,
        model: req.model,
        effort: req.effort,
        maxOutputTokens: req.maxOutputTokens,
        fen: req.fen,
        moveHistory: req.moveHistory,
        color: req.color,
      }),
      signal: req.signal,
    });
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
      return {
        ok: false,
        error: { code: 'timeout', message: 'Move request cancelled.' },
      };
    }
    return {
      ok: false,
      error: {
        code: 'network',
        message: 'Network error while requesting the move. Please retry.',
      },
    };
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();

  // Handle standard JSON error or non-streaming fallback response cleanly
  if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
    const data = (await res.json().catch(() => ({}))) as {
      error?: ApiErrorState;
      rawMove?: string;
      thoughts?: string | null;
      durationMs?: number;
    };
    if (!res.ok || data?.error) {
      return {
        ok: false,
        status: res.status,
        error: data?.error || {
          code: 'bad_response',
          message: `Model request failed (status ${res.status}). Check your API key and try again.`,
          status: res.status,
        },
      };
    }
    if (typeof data.rawMove === 'string' && data.rawMove.trim()) {
      if (data.thoughts && req.onThoughtChunk) {
        req.onThoughtChunk(data.thoughts, data.thoughts);
      }
      return {
        ok: true,
        rawMove: data.rawMove,
        thoughts: typeof data.thoughts === 'string' && data.thoughts.trim() ? data.thoughts.trim() : null,
        durationMs:
          typeof data.durationMs === 'number' && data.durationMs > 0
            ? data.durationMs
            : Math.max(1, Date.now() - startedAt),
      };
    }
    return {
      ok: false,
      error: {
        code: 'bad_response',
        message: 'The model returned an empty response. Try again or pick another model.',
      },
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulatedThoughts = '';
  let finalResult: StreamMoveResponse | null = null;
  let streamError: ApiErrorState | null = null;

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join('\n');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === 'thought') {
      const delta = typeof parsed.text === 'string' ? parsed.text : '';
      if (delta) {
        accumulatedThoughts += delta;
        req.onThoughtChunk?.(accumulatedThoughts, delta);
      }
    } else if (eventName === 'done') {
      const rawMove = typeof parsed.rawMove === 'string' ? parsed.rawMove : '';
      const thoughts =
        typeof parsed.thoughts === 'string' && parsed.thoughts.trim()
          ? parsed.thoughts.trim()
          : accumulatedThoughts.trim() || null;
      const durationMs =
        typeof parsed.durationMs === 'number' && parsed.durationMs > 0
          ? parsed.durationMs
          : Math.max(1, Date.now() - startedAt);
      if (rawMove) {
        finalResult = { ok: true, rawMove, thoughts, durationMs };
      } else {
        streamError = {
          code: 'bad_response',
          message: 'The model returned an empty move. Click Retry to ask again.',
        };
      }
    } else if (eventName === 'error') {
      const errObj = parsed.error as ApiErrorState | undefined;
      streamError = errObj || {
        code: 'bad_response',
        message: 'Streaming error occurred while generating the move.',
      };
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || '';
      for (const part of parts) {
        processBlock(part);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      processBlock(buffer);
    }
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
      return {
        ok: false,
        error: { code: 'timeout', message: 'Move request cancelled.' },
      };
    }
    if (!finalResult) {
      return {
        ok: false,
        error: {
          code: 'network',
          message: 'Connection interrupted while streaming the model response.',
        },
      };
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore
    }
  }

  if (finalResult) return finalResult;
  if (streamError) return { ok: false, error: streamError };
  return {
    ok: false,
    error: {
      code: 'bad_response',
      message: 'The model stream ended before returning a move. Click Retry to ask again.',
    },
  };
}
