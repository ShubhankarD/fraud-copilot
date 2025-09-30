export async function streamSSE(url: string, onToken: (t: string) => void, onDone: (err?: Error) => void) {
  const es = new EventSource(url);
  es.onmessage = (e) => {
    if (!e.data) return;
    if (e.data === '[DONE]') {
      es.close();
      onDone();
      return;
    }
    try {
      const payload = JSON.parse(e.data);
      if (typeof payload.token === 'string') onToken(payload.token);
    } catch {
      // fallback: treat as raw token
      onToken(String(e.data));
    }
  };
  es.onerror = () => {
    es.close();
    onDone(new Error('SSE connection error'));
  };
  return () => es.close();
}
