export type AgentScope = 'read' | 'write';

export interface AgentToken {
  id: string;
  name: string;
  scope: AgentScope;
  prefix: string;
  createdAt: number;
  lastUsedAt: number | null;
}

export class AgentTokensError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'AgentTokensError';
    this.code = code;
  }
}

export interface AgentTokensApi {
  list(): Promise<{ tokens: AgentToken[]; max: number }>;
  /** The secret is only ever returned here, once. */
  create(name: string, scope: AgentScope): Promise<{ token: string; info: AgentToken }>;
  revoke(id: string): Promise<void>;
}

function describe(code: string): string {
  switch (code) {
    case 'token_limit':
      return 'You have reached the maximum number of tokens. Revoke one first.';
    case 'unauthorized':
      return 'You are signed out. Sign in again to manage tokens.';
    default:
      return 'Something went wrong. Try again.';
  }
}

export function createAgentTokensApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): AgentTokensApi {
  async function request<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
    const res = await fetchImpl(path, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(method === 'POST' ? { 'x-requested-with': 'priority-calendar' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) {
      const code = data.error ?? 'unknown';
      throw new AgentTokensError(code, describe(code));
    }
    return data;
  }

  return {
    list: () => request('/api/agent-tokens', 'GET'),
    create: (name, scope) => request('/api/agent-tokens', 'POST', { name, scope }),
    async revoke(id) {
      await request('/api/agent-tokens/revoke', 'POST', { id });
    },
  };
}
