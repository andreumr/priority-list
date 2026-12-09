import { AuthError, createAuthApi } from './auth';

afterEach(() => {
  document.cookie = 'pc_signed_in=; Max-Age=0; Path=/';
});

describe('createAuthApi', () => {
  it('restore() makes no network request when there is no session indicator', async () => {
    const fetchImpl = vi.fn();
    const api = createAuthApi(fetchImpl as unknown as typeof fetch);
    expect(await api.restore()).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('restore() asks /api/me when the indicator cookie is present', async () => {
    document.cookie = 'pc_signed_in=1; Path=/';
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ user: { id: 'u', email: 'a@b.co' } }), { status: 200 }));
    const api = createAuthApi(fetchImpl as unknown as typeof fetch);
    expect(await api.restore()).toEqual({ id: 'u', email: 'a@b.co' });
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/me');
  });

  it('restore() returns null when the session is no longer valid', async () => {
    document.cookie = 'pc_signed_in=1; Path=/';
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{"error":"unauthorized"}', { status: 401 }));
    expect(await createAuthApi(fetchImpl as unknown as typeof fetch).restore()).toBeNull();
  });

  it('sends the CSRF header on mutating calls and maps server errors to friendly messages', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{"error":"invalid_code"}', { status: 400 }));
    const api = createAuthApi(fetchImpl as unknown as typeof fetch);
    await expect(api.verifyEmail('a@b.co', '123456')).rejects.toMatchObject({
      name: 'AuthError',
      code: 'invalid_code',
      message: expect.stringMatching(/wrong or has expired/i),
    });
    expect(fetchImpl.mock.calls[0][1].headers['x-requested-with']).toBe('priority-calendar');
    expect(AuthError).toBeDefined();
  });

  it('deleteAccount posts the confirmation email with the CSRF header and maps a mismatch', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{"error":"confirmation_mismatch"}', { status: 400 }));
    const api = createAuthApi(fetchImpl as unknown as typeof fetch);
    await api.deleteAccount('a@b.co');
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/account/delete');
    expect(fetchImpl.mock.calls[0][1].method).toBe('POST');
    expect(fetchImpl.mock.calls[0][1].headers['x-requested-with']).toBe('priority-calendar');
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body)).toEqual({ confirmEmail: 'a@b.co' });
    await expect(api.deleteAccount('x@b.co')).rejects.toMatchObject({
      code: 'confirmation_mismatch',
      message: expect.stringMatching(/does not match/i),
    });
  });
});
