import { createAgentTokensApi } from './agentTokens';

const info = { id: 'i', name: 'n', scope: 'read', prefix: 'pcat_abcd', createdAt: 1, lastUsedAt: null };

describe('createAgentTokensApi', () => {
  it('lists tokens with a GET and no CSRF header', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ tokens: [info], max: 10 }), { status: 200 }));
    const res = await createAgentTokensApi(fetchImpl as unknown as typeof fetch).list();
    expect(res.tokens).toEqual([info]);
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/agent-tokens');
    expect(fetchImpl.mock.calls[0][1].method).toBe('GET');
    expect(fetchImpl.mock.calls[0][1].headers['x-requested-with']).toBeUndefined();
  });

  it('creates with the CSRF header and returns the secret', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ token: 'pcat_x', info }), { status: 201 }));
    const res = await createAgentTokensApi(fetchImpl as unknown as typeof fetch).create('n', 'write');
    expect(res.token).toBe('pcat_x');
    expect(fetchImpl.mock.calls[0][1].headers['x-requested-with']).toBe('priority-calendar');
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ name: 'n', scope: 'write' });
  });

  it('revokes by id and maps errors to friendly messages', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{"error":"token_limit"}', { status: 409 }));
    const api = createAgentTokensApi(fetchImpl as unknown as typeof fetch);
    await api.revoke('abc');
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/agent-tokens/revoke');
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ id: 'abc' });
    await expect(api.create('n', 'read')).rejects.toMatchObject({ code: 'token_limit', message: expect.stringMatching(/maximum/i) });
  });
});
