import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgentAccessSection } from './AgentAccessSection';
import { AgentTokensError } from '../lib/agentTokens';
import type { AgentToken, AgentTokensApi } from '../lib/agentTokens';

const token = (over: Partial<AgentToken> = {}): AgentToken => ({
  id: 't1',
  name: 'Claude Code',
  scope: 'read',
  prefix: 'pcat_AbCd',
  createdAt: 1_700_000_000_000,
  lastUsedAt: null,
  ...over,
});

function makeApi(initial: AgentToken[] = [], overrides: Partial<AgentTokensApi> = {}): AgentTokensApi {
  return {
    list: vi.fn().mockResolvedValue({ tokens: initial, max: 10 }),
    create: vi.fn().mockImplementation(async (name: string, scope: 'read' | 'write') => ({
      token: 'pcat_SECRETSECRETSECRET',
      info: token({ id: 'new', name, scope }),
    })),
    revoke: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('AgentAccessSection', () => {
  it('explains what it is for and the privacy implication', async () => {
    render(<AgentAccessSection api={makeApi()} origin="https://cal.example" />);
    expect(screen.getByRole('heading', { name: 'Agent access' })).toBeInTheDocument();
    expect(screen.getByText(/sent to that agent's model provider/i)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /create token/i })).toBeEnabled());
  });

  it('lists tokens with access level, prefix and last use, without any secret', async () => {
    const api = makeApi([token(), token({ id: 't2', name: 'Cursor', scope: 'write', lastUsedAt: 1_700_000_000_000 })]);
    render(<AgentAccessSection api={api} />);
    const list = await screen.findByRole('list', { name: /access tokens/i });
    const items = within(list).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Claude Code');
    expect(items[0]).toHaveTextContent(/read only/i);
    expect(items[0]).toHaveTextContent('pcat_AbCd');
    expect(items[0]).toHaveTextContent(/never used/i);
    expect(items[1]).toHaveTextContent(/read and write/i);
    expect(items[1]).toHaveTextContent(/last used/i);
  });

  it('creates a read-only token by default and shows the secret, address and command once', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<AgentAccessSection api={api} origin="https://cal.example" />);
    await waitFor(() => expect(screen.getByRole('button', { name: /create token/i })).toBeEnabled());

    await user.type(screen.getByLabelText('Token name'), '  My agent ');
    await user.click(screen.getByRole('button', { name: /create token/i }));

    expect(api.create).toHaveBeenCalledWith('My agent', 'read');
    const panel = await screen.findByRole('region', { name: /new token/i });
    expect(within(panel).getByLabelText('Token')).toHaveValue('pcat_SECRETSECRETSECRET');
    expect(within(panel).getByLabelText('Server address')).toHaveValue('https://cal.example/mcp');
    expect(panel).toHaveTextContent(
      'claude mcp add --transport http priority-calendar https://cal.example/mcp --header "Authorization: Bearer pcat_SECRETSECRETSECRET"',
    );
    expect(panel).toHaveTextContent(/shown only once/i);
    expect(within(screen.getByRole('list', { name: /access tokens/i })).getByText('My agent')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /done, i have copied it/i }));
    expect(screen.queryByRole('region', { name: /new token/i })).toBeNull();
    expect(screen.queryByDisplayValue('pcat_SECRETSECRETSECRET')).toBeNull();
    expect(document.body).not.toHaveTextContent('pcat_SECRETSECRETSECRET');
  });

  it('can create a read and write token', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<AgentAccessSection api={api} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /create token/i })).toBeEnabled());
    await user.type(screen.getByLabelText('Token name'), 'Writer');
    await user.selectOptions(screen.getByLabelText('Access'), 'write');
    await user.click(screen.getByRole('button', { name: /create token/i }));
    expect(api.create).toHaveBeenCalledWith('Writer', 'write');
  });

  it('copies the token to the clipboard', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    render(<AgentAccessSection api={api} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /create token/i })).toBeEnabled());
    await user.type(screen.getByLabelText('Token name'), 'x');
    await user.click(screen.getByRole('button', { name: /create token/i }));
    await screen.findByRole('region', { name: /new token/i });
    await user.click(screen.getByRole('button', { name: /copy token/i }));
    expect(await screen.findByText(/copied token/i)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('pcat_SECRETSECRETSECRET');
  });

  it('revokes a token and removes it from the list', async () => {
    const user = userEvent.setup();
    const api = makeApi([token()]);
    render(<AgentAccessSection api={api} />);
    await user.click(await screen.findByRole('button', { name: 'Revoke Claude Code' }));
    expect(api.revoke).toHaveBeenCalledWith('t1');
    await waitFor(() => expect(screen.queryByRole('list', { name: /access tokens/i })).toBeNull());
  });

  it('blocks creation at the token limit and explains why', async () => {
    const tokens = Array.from({ length: 10 }, (_, i) => token({ id: `t${i}`, name: `T${i}` }));
    render(<AgentAccessSection api={makeApi(tokens)} />);
    expect(await screen.findByText(/maximum/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create token/i })).toBeDisabled();
  });

  it('shows a readable error when creating fails', async () => {
    const user = userEvent.setup();
    const api = makeApi([], { create: vi.fn().mockRejectedValue(new AgentTokensError('token_limit', 'You have reached the maximum number of tokens. Revoke one first.')) });
    render(<AgentAccessSection api={api} />);
    await waitFor(() => expect(screen.getByRole('button', { name: /create token/i })).toBeEnabled());
    await user.type(screen.getByLabelText('Token name'), 'x');
    await user.click(screen.getByRole('button', { name: /create token/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/maximum number of tokens/i);
  });

  it('shows an error when the list cannot be loaded', async () => {
    render(<AgentAccessSection api={makeApi([], { list: vi.fn().mockRejectedValue(new Error('x')) })} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load/i);
    expect(screen.getByRole('button', { name: /create token/i })).toBeDisabled();
  });
});
