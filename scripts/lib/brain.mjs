// Minimal client for Martin's brain (brain.pavion.net), which speaks MCP over HTTP.
// Used by scheduled jobs to add to-dos. Needs a brain client token with write access
// (brain: Admin > AI assistants, or `php artisan brain:token sbsouthport --client=sbsouthport --write`).

export function brainClient(url, token) {
  let session = null;
  let id = 0;
  async function rpc(method, params, notify = false) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(session ? { 'Mcp-Session-Id': session } : {}),
      },
      body: JSON.stringify(notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++id, method, params }),
    });
    session = res.headers.get('mcp-session-id') ?? session;
    if (!res.ok) throw new Error(`brain ${method}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    if (notify) return null;
    const text = await res.text();
    // Streamable HTTP may answer as server-sent events: take the last data line.
    const json = res.headers.get('content-type')?.includes('text/event-stream')
      ? JSON.parse(text.split('\n').filter((l) => l.startsWith('data:')).pop().slice(5))
      : JSON.parse(text);
    if (json.error) throw new Error(`brain ${method}: ${json.error.message}`);
    return json.result;
  }
  let ready = null;
  const init = () => (ready ??= rpc('initialize', {
    protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'sb-directory-data-check', version: '1.0.0' },
  }).then(() => rpc('notifications/initialized', {}, true)));
  return {
    async call(name, args) {
      await init();
      const r = await rpc('tools/call', { name, arguments: args });
      if (r?.isError) throw new Error(`brain ${name}: ${r.content?.map((c) => c.text).join(' ')}`);
      return r;
    },
  };
}
