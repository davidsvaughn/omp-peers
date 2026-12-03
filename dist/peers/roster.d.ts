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
    content: string | Array<{
        type: string;
        text?: string;
    }>;
}
/** Opening tag of the identity note: a system prompt block starting with it is ours. */
export declare const IDENTITY_TAG = "<peers>";
/** One live peer: name, harness(pid), cwd, busy/idle, activity and todo count. */
export declare function formatPeerRow(peer: PeerRecord): string;
/** Identity, addressing and alias guidance for the system prompt. Depends only on the own name and host mode. */
export declare function buildIdentityNote(ownName: string, mode: RosterMode): string;
/** The live peers right now, for the `context` event; undefined when no other peer is live. */
export declare function buildRosterNote(peers: PeerRecord[]): string | undefined;
/** The system prompt with our identity note as its last block, replacing any earlier copy of it. */
export declare function withIdentityNote(systemPrompt: unknown, note: string): string[];
/**
 * Fold `note` into the last user message (string content is suffixed, array
 * content is pushed) or append a fresh user message when none exists.
 * Mutates `messages` in place and returns it.
 */
export declare function appendNoteToMessages(messages: RosterMessage[], note: string): RosterMessage[];
