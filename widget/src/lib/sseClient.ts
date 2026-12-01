export interface ParsedSSEFrame {
  id: number | null;
  event: string;
  data: unknown;
}

export interface SSEClientOptions {
  url: string;
  getToken: () => string | null;
  onFrame: (frame: ParsedSSEFrame) => void;
  onStatusChange: (status: 'connecting' | 'connected' | 'reconnecting' | 'disconnected') => void;
  signal: AbortSignal;
}

export async function startSSEStream(options: SSEClientOptions): Promise<void> {
  let lastEventId: number | null = null;
  let backoffMs = 1000;

  while (!options.signal.aborted) {
    const token = options.getToken();
    if (!token) {
      options.onStatusChange('disconnected');
      return;
    }

    options.onStatusChange(lastEventId ? 'reconnecting' : 'connecting');

    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
      };
      if (lastEventId !== null) {
        headers['Last-Event-ID'] = String(lastEventId);
      }

      const sep = options.url.includes('?') ? '&' : '?';
      const streamUrl = `${options.url}${sep}_t=${Date.now()}`;

      const response = await fetch(streamUrl, {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: options.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`SSE HTTP ${response.status}`);
      }

      options.onStatusChange('connected');
      backoffMs = 1000;

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (!options.signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const rawFrame of parts) {
          if (!rawFrame.trim() || rawFrame.startsWith(':')) continue;

          let frameId: number | null = null;
          let frameEvent = 'message';
          const dataLines: string[] = [];

          for (const line of rawFrame.split('\n')) {
            if (line.startsWith('id:')) {
              const parsed = Number(line.slice(3).trim());
              if (!Number.isNaN(parsed)) frameId = parsed;
            } else if (line.startsWith('event:')) {
              frameEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (frameId !== null && frameId > 0) {
            lastEventId = frameId;
          }

          if (dataLines.length > 0) {
            const rawData = dataLines.join('\n');
            let parsedData: unknown = rawData;
            try {
              parsedData = JSON.parse(rawData);
            } catch {
              // keep raw string
            }
            options.onFrame({ id: frameId, event: frameEvent, data: parsedData });
          }
        }
      }
    } catch (err) {
      if (options.signal.aborted) break;
      console.warn('SSE disconnected, reconnecting...', err);
    }

    if (options.signal.aborted) break;
    options.onStatusChange('reconnecting');
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
    backoffMs = Math.min(backoffMs * 2, 10000);
  }

  options.onStatusChange('disconnected');
}
