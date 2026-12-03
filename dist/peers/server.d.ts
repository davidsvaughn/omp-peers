/**
 * Socket transport between peer processes.
 *
 * Address seam: Windows serves a named pipe (`\\.\pipe\peers-<pid>`),
 * everywhere else a unix socket (`<state>/peers/<pid>.sock`). Both sides go
 * through `node:net` with a plain string address, so one code path covers
 * both. Frames are newline-delimited JSON (`PeerFrame`); every frame gets a
 * one-line `PeerReply`.
 *
 * Inbound policy lives here: hop cap (MAX_HOPS — a chain of agent-to-agent relays
 * past a human prompt is refused, never relayed) and 400ms per-sender burst
 * coalescing (N frames in one window cost one wake, not N).
 */
import type { PeerFrame, PeerReply } from '../types.js';
/**
 * Max agent-to-agent relays from the last human prompt before refusal. The cap exists only to stop a runaway loop of
 * agents waking each other with no person involved; an orchestrator relaying between several agents legitimately
 * runs deep chains, so the default is high. `OMP_PEERS_MAX_HOPS` overrides it (a positive integer).
 */
export declare const DEFAULT_MAX_HOPS = 32;
export declare function maxHopsFrom(value: string | undefined): number;
export declare const MAX_HOPS: number;
/** Burst window: frames from one sender inside it become a single wake. */
export declare const COALESCE_MS = 400;
/**
 * How long an outbound send waits for the receiver's delivery receipt. The receiver answers only after it has handed
 * the message to its session, which can take longer than this while that session is busy; the message still arrives.
 */
export declare const PEER_REQUEST_TIMEOUT_MS = 8000;
/** Idle server-side sockets are destroyed after this long without a frame. */
export declare const SOCKET_IDLE_MS = 30000;
/** Largest buffered frame per socket before the connection is dropped. */
export declare const MAX_FRAME_BYTES = 1048576;
/** Where this peer listens (and where others reach it). */
export declare function peerSocketAddress(stateDir: string, pid: number): string;
export interface InboundMessage {
    from: string;
    body: string;
    replyTo?: string;
    /** `replyTo` is a request id the sender waits on (see {@link PeerFrame}). */
    request?: boolean;
    hop: number;
}
export interface PeerServerOptions {
    address: string;
    ownName: () => string;
    onMessage: (msg: InboundMessage) => Promise<string>;
    onWarn?: (message: string) => void;
    coalesceMs?: number;
}
export interface PeerServerHandle {
    address: string;
    /** `unlinkSocket: false` leaves the unix socket path for a successor node. */
    stop(opts?: {
        unlinkSocket?: boolean;
    }): void;
}
/**
 * Serve one peer address. `onMessage` runs once per coalesced batch and its
 * return becomes the reply `outcome`. Never throws into the host.
 */
export declare function startPeerServer(opts: PeerServerOptions): PeerServerHandle;
/**
 * One request/response round trip to a peer socket. Resolves `undefined`
 * when the socket closes before replying (peer gone — caller reaps).
 */
export declare function requestPeer(address: string, frame: PeerFrame, timeoutMs?: number): Promise<PeerReply | undefined>;
