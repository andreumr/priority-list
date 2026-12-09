import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AgentTokensError } from '../lib/agentTokens';
import type { AgentScope, AgentToken, AgentTokensApi } from '../lib/agentTokens';
import './AgentAccessSection.css';

export interface AgentAccessSectionProps {
  api: AgentTokensApi;
  /** Origin the MCP address is built from; defaults to the page's own. */
  origin?: string;
}

const SCOPE_LABEL: Record<AgentScope, string> = { read: 'Read only', write: 'Read and write' };

function formatLastUsed(ts: number | null): string {
  return ts === null ? 'Never used' : `Last used ${new Date(ts).toLocaleDateString()}`;
}

interface Created {
  name: string;
  secret: string;
}

export function AgentAccessSection({ api, origin }: AgentAccessSectionProps) {
  const base = origin ?? (typeof window === 'undefined' ? '' : window.location.origin);
  const url = `${base}/mcp`;
  const [tokens, setTokens] = useState<AgentToken[] | null>(null);
  const [max, setMax] = useState(10);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<AgentScope>('read');
  const [created, setCreated] = useState<Created | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .list()
      .then((res) => {
        if (cancelled) return;
        setTokens(res.tokens);
        setMax(res.max);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your tokens.');
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof AgentTokensError ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const result = await api.create(name.trim(), scope);
      setTokens((prev) => [result.info, ...(prev ?? [])]);
      setCreated({ name: result.info.name, secret: result.token });
      setName('');
    });
  };

  const handleRevoke = (token: AgentToken) =>
    run(async () => {
      await api.revoke(token.id);
      setTokens((prev) => (prev ?? []).filter((t) => t.id !== token.id));
    });

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied(null);
    }
  };

  const command = created
    ? `claude mcp add --transport http priority-calendar ${url} --header "Authorization: Bearer ${created.secret}"`
    : '';
  const atLimit = (tokens?.length ?? 0) >= max;

  return (
    <section className="settings-section agent-access" aria-labelledby="agent-access-title">
      <h3 className="sheet-section-title" id="agent-access-title">
        Agent access
      </h3>
      <p className="agent-note">
        Let your own AI agents (Claude Code or any MCP client) read your entries, and edit them with a read and write
        token. Anything an agent reads is sent to that agent&apos;s model provider.
      </p>

      {created && (
        <div className="agent-created" role="region" aria-label="New token">
          <p className="agent-warning">
            Copy the token for <strong>{created.name}</strong> now. It is shown only once.
          </p>
          <label className="account-label">
            Token
            <input className="sheet-input agent-secret" readOnly value={created.secret} aria-label="Token" />
          </label>
          <button type="button" className="account-secondary" onClick={() => copy('token', created.secret)}>
            Copy token
          </button>
          <label className="account-label">
            Server address
            <input className="sheet-input agent-secret" readOnly value={url} aria-label="Server address" />
          </label>
          <button type="button" className="account-secondary" onClick={() => copy('address', url)}>
            Copy address
          </button>
          <p className="agent-note">Claude Code setup command:</p>
          <code className="agent-command">{command}</code>
          <button type="button" className="account-secondary" onClick={() => copy('command', command)}>
            Copy command
          </button>
          {copied && <p role="status">Copied {copied}.</p>}
          <button
            type="button"
            className="account-primary"
            onClick={() => {
              setCreated(null);
              setCopied(null);
            }}
          >
            Done, I have copied it
          </button>
        </div>
      )}

      {tokens !== null && tokens.length > 0 && (
        <ul className="agent-list" aria-label="Access tokens">
          {tokens.map((t) => (
            <li key={t.id} className="agent-token">
              <div className="agent-token-info">
                <strong>{t.name}</strong>
                <span className="agent-token-meta">
                  {SCOPE_LABEL[t.scope]} · {t.prefix}… · {formatLastUsed(t.lastUsedAt)}
                </span>
              </div>
              <button
                type="button"
                className="account-danger-link"
                disabled={busy}
                aria-label={`Revoke ${t.name}`}
                onClick={() => handleRevoke(t)}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}

      <form className="account-form" onSubmit={handleCreate}>
        <label className="account-label">
          Token name
          <input
            className="sheet-input"
            value={name}
            maxLength={60}
            placeholder="Claude Code"
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <label className="account-label">
          Access
          <select className="sheet-input" value={scope} onChange={(e) => setScope(e.target.value as AgentScope)}>
            <option value="read">Read only</option>
            <option value="write">Read and write</option>
          </select>
        </label>
        <button type="submit" className="account-secondary" disabled={busy || atLimit || tokens === null}>
          Create token
        </button>
        {atLimit && <p className="agent-note">You have {max} tokens, the maximum. Revoke one to create another.</p>}
      </form>

      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
    </section>
  );
}
