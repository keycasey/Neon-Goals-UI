import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it, vi } from 'vitest';

it.each([307, 308])('never forwards pairing writes on HTTP %i', async status => {
  const seen: string[] = [];
  const server = createServer((req, res) => {
    req.resume();
    seen.push(req.method + ' ' + req.url);
    if (req.url === '/sink') res.end('{}');
    else res.writeHead(status, { Location: '/sink' }).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('Expected loopback');
    vi.resetModules();
    vi.doMock('@/lib/apiConfig', () => ({ API_BASE_URL: 'http://127.0.0.1:' + address.port }));
    const { apiClient } = await import('./apiClient');
    const base = '/team-access/projects/pilot/pairing/';
    for (const action of ['complete', 'begin', 'start', 'confirmation', 'settings']) {
      await expect(apiClient.post(base + action, { fixture: true }, false)).rejects.toThrow();
      expect(seen.splice(0)).toEqual(['POST /api' + base + action]);
    }
    await apiClient.post('/control', {}, false);
    expect(seen).toEqual(['POST /api/control', 'POST /sink']);
  } finally {
    vi.doUnmock('@/lib/apiConfig');
    server.close();
    server.closeAllConnections();
  }
});
