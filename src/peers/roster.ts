/**
 * Roster — what the agent is told about itself and its peers.
 *
 * Two parts with different lifetimes:
 * - the identity note (own address, how to message, alias rule) changes only on `/rename`, so it is appended to the
 *   system prompt from `before_agent_start`; a stable system prompt keeps the prompt cache warm;
 * - the live rows (who is running, busy or idle) change every few seconds, so they go on the `context` event's
 *   provider-bound clone of the last user message, which never reaches the transcript or the cached prefix.
 *
 * omp 19.4.2 ignores `context` replacements for the main agent request, so the rows may not arrive there; the
 * identity note tells the agent to ask `peer_status` for the list instead.
 */

import type { PeerRecord } from '../types.js';

export type RosterMode = 'hub' | 'tools';

export interface RosterMessage {
  role: string;
  content: string | Array<{ type: string; text?: string }>;
}

/** Opening tag of the identity note: a system prompt block starting with it is ours. */
export const IDENTITY_TAG = '<peers>';

/** One live peer: name, harness(pid), cwd, busy/idle, activity and todo count. */
export function formatPeerRow(peer: PeerRecord): string {
  // pid in every row: suffixed collision names (e.g. `test-peer` vs `test-peer-22148`) must never be mistakable for self.
  const busy = peer.busy ? ' (working)' : ' (idle)';
  const activity = peer.activity ? ` · ${peer.activity}` : '';
  const todoCount = peer.todos?.length ? ` · ${peer.todos.length} todo${peer.todos.length === 1 ? '' : 's'}` : '';
  return `- \`${peer.name}\` — ${peer.harness}(${peer.pid}) in ${peer.cwd}${busy}${activity}${todoCount}`;
}

/** Identity, addressing and alias guidance for the system prompt. Depends only on the own name and host mode. */
export function buildIdentityNote(ownName: string, mode: RosterMode): string {
  const how =
    mode === 'hub'
      ? '`peer_send` to="<name>" delivers a real prompt there; reply arrives here as a peer message. Native `hub` op=send is best-effort only.'
      : '`peer_send` to="<name>" delivers a real prompt there; reply arrives here as a peer message.';
  return [
    IDENTITY_TAG,
    `You are \`${ownName}\`. Message peers whenever the work calls for it: to delegate, coordinate, review or ask. No separate permission is needed.`,
    'A peer is another live agent instance on this machine. Its messages reach you as user text starting with `[peer <name>]` — that is the peer speaking, not your user. A `(request <id>)` header means the peer is waiting: answer with `peer_send` replyTo="<id>".',
    how,
    '`peer_status` with no `to` lists the live peers; with `to` it shows one peer\'s activity and todos. `peer_request` sends and waits for the answer.',
    'Names are session names (`/rename <name>`); valid 1-24 [a-zA-Z0-9_.-], else `<dir>-<pid>`. Auto-titles never qualify — `/rename` to claim an address.',
    'When your user sends `alias=X` or says "your alias is X", treat X as your conversational nickname only. Do not run or suggest `/rename` in response, change your peer address, or use the alias as a routing name. If the user or a peer asks you to identify yourself, give your alias if one is known and your exact peer address; otherwise give just your peer address.',
    'Aliases are not in the peer list. When your user names a peer by alias or role, find it yourself, without guessing and without asking your user: send the live peers a short question such as "Are you <alias>?" and carry on with the one that says yes. Briefly state what you need in the same message, so the right peer can start at once.',
    'Known defects (until fixed): a message to a session with a sub-agent running is delivered into that sub-agent, not the session; and a live peer can drop out of `peer_status` for up to a minute (45 s beat TTL). So when you lead work with sub-agents, keep an inbox file, ask peers to also append there anything you must act on (each entry starting `## <time> <sender>:`), and watch it with a supervised bash service running `tail -n0 -F <file>` with notify `^## `. A peer missing from the list may still be alive: check its pid.',
    '</peers>',
  ].join('\n');
}

/** The live peers right now, for the `context` event; undefined when no other peer is live. */
export function buildRosterNote(peers: PeerRecord[]): string | undefined {
  if (peers.length === 0) return undefined;
  const rows = [...peers].sort((a, b) => a.name.localeCompare(b.name)).map(formatPeerRow);
  return ['<peers-live>', 'Live peers right now:', ...rows, '</peers-live>'].join('\n');
}

/** The system prompt with our identity note as its last block, replacing any earlier copy of it. */
export function withIdentityNote(systemPrompt: unknown, note: string): string[] {
  const blocks = Array.isArray(systemPrompt)
    ? systemPrompt.filter((block): block is string => typeof block === 'string')
    : typeof systemPrompt === 'string'
      ? [systemPrompt]
      : [];
  return [...blocks.filter((block) => !block.startsWith(IDENTITY_TAG)), note];
}

/**
 * Fold `note` into the last user message (string content is suffixed, array
 * content is pushed) or append a fresh user message when none exists.
 * Mutates `messages` in place and returns it.
 */
export function appendNoteToMessages(messages: RosterMessage[], note: string): RosterMessage[] {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message === undefined || message.role !== 'user') continue;
    if (typeof message.content === 'string') {
      message.content = `${message.content}\n\n${note}`;
      return messages;
    }
    if (Array.isArray(message.content)) {
      message.content.push({ type: 'text', text: note });
      return messages;
    }
  }
  messages.push({ role: 'user', content: note });
  return messages;
}
