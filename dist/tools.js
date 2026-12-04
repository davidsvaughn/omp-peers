/**
 * Agent tool surface: `peer_send`, `peer_status`, and `peer_request`.
 *
 * Registered UNCONDITIONALLY in every mode: on omp hosts the bridge carries
 * peers as native `hub` refs, but those are best-effort (the bridge may bind
 * a foreign registry copy on compiled hosts), so `peer_send {to, message,
 * replyTo?}` is THE guaranteed agent path everywhere. `peer_status` reads the
 * heartbeat, which mirrors each peer's NATIVE todo list and current activity —
 * there is no peer-owned todo to maintain. Explicit names only — `to:"all"`
 * is refused.
 */
import { randomUUID } from 'node:crypto';
import { formatBeatAge } from './peers/presence.js';
import { buildRosterNote } from './peers/roster.js';
export function registerPeerSendTool(pi, deps) {
    pi.registerTool({
        name: 'peer_send',
        label: 'Peer Send',
        description: 'Send a message to another live peer instance by name (see `/peers`). Use it whenever the work calls for it: delegating, coordinating, reviewing or asking. It is delivered as a real prompt: it steers the peer mid-turn or wakes it if idle. Fire-and-forget — the peer\'s reply arrives as a separate peer message.',
        parameters: {
            type: 'object',
            properties: {
                to: { type: 'string', description: 'Peer name, as listed by `/peers`' },
                message: { type: 'string', description: 'Message body' },
                replyTo: { type: 'string', description: 'Answering a `(request <id>)`? Pass that id here so the waiting peer_request receives your reply.' },
            },
            required: ['to', 'message'],
            additionalProperties: false,
        },
        execute: async (_toolCallId, params) => {
            try {
                const to = typeof params['to'] === 'string' ? params['to'] : '';
                const message = typeof params['message'] === 'string' ? params['message'] : '';
                const replyTo = typeof params['replyTo'] === 'string' ? params['replyTo'] : undefined;
                return { content: [{ type: 'text', text: await deps.send(to, message, replyTo) }] };
            }
            catch (err) {
                return {
                    content: [{ type: 'text', text: `peer_send failed: ${err instanceof Error ? err.message : String(err)}` }],
                };
            }
        },
    });
}
/** Checklist box for one native/legacy todo status. */
function todoBox(status) {
    switch (status) {
        case 'completed':
        case 'done':
            return '[x]';
        case 'in_progress':
        case 'doing':
            return '[~]';
        case 'blocked':
            return '[!]';
        case 'abandoned':
            return '[-]';
        default:
            return '[ ]';
    }
}
function todoLine(todo) {
    const blocker = todo.status === 'blocked' && todo.blocker ? ` — ${todo.blocker}` : '';
    return `- ${todoBox(todo.status)} ${todo.text}${blocker}`;
}
/** Native phases render as headers; todos without one stay flat. */
function renderTodos(todos) {
    const lines = [`Todos (${todos.length}):`];
    const groups = new Map();
    for (const todo of todos) {
        const phase = todo.phase ?? '';
        const group = groups.get(phase);
        if (group === undefined)
            groups.set(phase, [todo]);
        else
            group.push(todo);
    }
    for (const [phase, group] of groups) {
        if (phase !== '')
            lines.push(`Phase: ${phase}`);
        for (const todo of group)
            lines.push(todoLine(todo));
    }
    return lines;
}
export function registerPeerStatusTool(pi, deps) {
    pi.registerTool({
        name: 'peer_status',
        label: 'Peer Status',
        description: "Without `to`: list every live peer (name, harness, cwd, busy/idle, activity, todo count). With `to`: what that peer is doing — busy/idle, current activity, its native todo list (grouped by phase, newest state), and last heartbeat age.",
        parameters: {
            type: 'object',
            properties: {
                to: { type: 'string', description: 'Peer name; omit to list all live peers' },
            },
            additionalProperties: false,
        },
        execute: async (_toolCallId, params) => {
            try {
                const to = typeof params['to'] === 'string' ? params['to'] : '';
                const peers = await deps.listPeers();
                if (to === '') {
                    const roster = buildRosterNote(peers);
                    return { content: [{ type: 'text', text: roster ?? 'No other peers are live right now.' }] };
                }
                const peer = peers.find((p) => p.name === to);
                if (peer === undefined) {
                    const known = peers.map((p) => p.name).join(', ') || 'none';
                    return { content: [{ type: 'text', text: `No live peer named "${to}". Live peers: ${known}` }] };
                }
                const now = deps.now?.() ?? Date.now();
                const lines = [
                    `\`${peer.name}\` is ${peer.busy ? 'working' : 'idle'} in ${peer.cwd} · beat ${formatBeatAge(peer.beatAt, now)}.`,
                    `Activity: ${peer.activity ?? '—'}`,
                ];
                if (peer.todos !== undefined && peer.todos.length > 0) {
                    lines.push(...renderTodos(peer.todos));
                }
                else {
                    lines.push('Todos: none');
                }
                return { content: [{ type: 'text', text: lines.join('\n') }] };
            }
            catch (err) {
                return { content: [{ type: 'text', text: `peer_status failed: ${err instanceof Error ? err.message : String(err)}` }] };
            }
        },
    });
}
async function statusHintFor(to, listPeers, now) {
    try {
        const peers = await listPeers();
        const peer = peers.find((p) => p.name === to);
        if (peer === undefined)
            return `No live peer named "${to}". Use /peers to see who is live.`;
        return `\`${peer.name}\` is ${peer.busy ? 'working' : 'idle'} · ${peer.activity ?? 'no activity'} · ${peer.todos?.length ?? 0} todos · beat ${formatBeatAge(peer.beatAt, now)}.`;
    }
    catch {
        return 'Use peer_status for details.';
    }
}
export function registerPeerRequestTool(pi, deps) {
    pi.registerTool({
        name: 'peer_request',
        label: 'Peer Request',
        description: 'Send a message to another live peer and wait for a matching reply with a timeout. `to` is the peer name, `message` the body. `timeout_ms` defaults to 30000 and is clamped between 5000 and 120000. `replyTo` is an optional correlation id; one is generated if omitted. The tool returns the reply body or a timeout message with a peer_status hint.',
        parameters: {
            type: 'object',
            properties: {
                to: { type: 'string', description: 'Peer name, as listed by `/peers`' },
                message: { type: 'string', description: 'Message body' },
                timeout_ms: { type: 'number', description: 'Reply timeout in milliseconds (5000–120000, default 30000)' },
                replyTo: { type: 'string', description: 'Optional correlation id; generated if omitted' },
            },
            required: ['to', 'message'],
            additionalProperties: false,
        },
        execute: async (_toolCallId, params) => {
            const to = typeof params['to'] === 'string' ? params['to'] : '';
            const message = typeof params['message'] === 'string' ? params['message'] : '';
            if (to === '' || message === '') {
                return { content: [{ type: 'text', text: 'Both `to` and `message` are required.' }] };
            }
            let timeoutMs = 30_000;
            if ('timeout_ms' in params) {
                const n = Number(params['timeout_ms']);
                if (Number.isFinite(n)) {
                    timeoutMs = Math.max(5_000, Math.min(120_000, Math.trunc(n)));
                }
            }
            const replyTo = typeof params['replyTo'] === 'string' && params['replyTo'] !== ''
                ? params['replyTo']
                : randomUUID();
            const pending = deps.getPendingReplies();
            if (pending === undefined) {
                return { content: [{ type: 'text', text: 'peers not started.' }] };
            }
            // Shutdown can settle this waiter while send() still awaits its receipt.
            const { promise, resolve } = Promise.withResolvers();
            pending.set(replyTo, { resolve, reject: resolve });
            try {
                const receipt = await deps.send(to, message, {
                    ownName: deps.ownName(),
                    hop: deps.getHop(to),
                    isReply: false,
                    listPeers: deps.listPeers,
                    replyTo,
                    request: true,
                });
                // "Sent to …" is on the receiver's socket without a receipt yet: it arrives, so its answer is still awaited.
                const queueable = receipt.startsWith('Delivered to') ||
                    receipt.startsWith('Held at') ||
                    receipt.startsWith('Queued at') ||
                    receipt.startsWith('Sent to');
                if (!queueable) {
                    // Not a queueable delivery — e.g. unknown peer, refused, or it
                    // matched a pending request on the far end and was consumed.
                    pending.delete(replyTo);
                    return { content: [{ type: 'text', text: receipt }] };
                }
                if (!pending.has(replyTo)) {
                    // A very fast reply already arrived and resolved before sendToPeer
                    // returned; the promise is already resolved.
                    const body = await promise;
                    if (body instanceof Error)
                        throw body;
                    return { content: [{ type: 'text', text: `Reply from ${to}: ${body}` }] };
                }
                const entry = pending.get(replyTo);
                entry.timer = setTimeout(() => {
                    if (pending.has(replyTo)) {
                        pending.delete(replyTo);
                        resolve(new Error('timeout'));
                    }
                }, timeoutMs);
                const body = await promise;
                if (body instanceof Error)
                    throw body;
                return { content: [{ type: 'text', text: `Reply from ${to}: ${body}` }] };
            }
            catch (err) {
                pending.delete(replyTo);
                if (err instanceof Error && err.message === 'timeout') {
                    const now = deps.getNow?.() ?? Date.now();
                    const hint = await statusHintFor(to, deps.listPeers, now);
                    return { content: [{ type: 'text', text: `Request to ${to} timed out after ${timeoutMs}ms. ${hint}` }] };
                }
                return { content: [{ type: 'text', text: `peer_request failed: ${err instanceof Error ? err.message : String(err)}` }] };
            }
        },
    });
}
