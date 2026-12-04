# omp-peers

**Cross-session peer awareness for [Oh My Pi](https://github.com/can1357/oh-my-pi) and pi.** This installation scopes peer discovery and delivery to one Git worktree (the canonical working directory outside Git). Separate checkouts do not share peers, even when their directory names match. Restart existing sessions after upgrading from the machine-wide registry. This is routing isolation, not a sandbox against other programs running as your OS user.

```text
/peers                      main-peer · omp(12776) · C:\work\api · glm-5.3-flash · idle · beat 3s ago
/rename backend             that's it — your session name IS your peer address
peer_send to="backend" ...  injects a real prompt into that instance's agent
```

**What an agent actually sees, every prompt** — the `<peers>` identity note, appended to the system prompt:

```text
<peers>
You are `main-peer`. Message peers whenever the work calls for it: to delegate, coordinate, review or ask. No separate permission is needed.
A peer is another live agent instance on this machine. Its messages reach you as user text starting with `[peer <name>]` — that is the peer speaking, not your user. A `(request <id>)` header means the peer is waiting: answer with `peer_send` replyTo="<id>".
`peer_send` to="<name>" delivers a real prompt there; reply arrives here as a peer message.
`peer_status` with no `to` lists the live peers; with `to` it shows one peer's activity and todos. `peer_request` sends and waits for the answer.
Names are session names (`/rename <name>`); valid 1-24 [a-zA-Z0-9_.-], else `<dir>-<pid>`. Auto-titles never qualify — `/rename` to claim an address.
When your user sends `alias=X` or says "your alias is X", treat X as your conversational nickname only. Do not run or suggest `/rename` in response, change your peer address, or use the alias as a routing name. If the user or a peer asks you to identify yourself, give your alias if one is known and your exact peer address; otherwise give just your peer address.
Aliases are not in the peer list. When your user names a peer by alias or role, find it yourself, without guessing and without asking your user: send the live peers a short question such as "Are you <alias>?" and carry on with the one that says yes. Briefly state what you need in the same message, so the right peer can start at once.
</peers>
```

When other peers are live, a `<peers-live>` list of them is also added to the last user message on the host's `context` event. That list changes every few seconds, so it stays out of the system prompt and its prompt cache. omp 19.4.2 ignores `context` replacements for the main agent request, so on that version the list doesn't arrive there; `peer_status` with no `to` gives the same list.

## What it does

- **Install = opt-in.** Every omp/pi instance with the plugin loaded announces itself to a machine-global state dir and shows up in everyone's `/peers`. No join/leave commands, no channels.
- **Peer name = session name.** Rename a session with the host's builtin `/rename <name>`; the peer address follows within seconds — even while everything is running, and across restarts. First-wins collision handling: if two instances take the same name, the older keeps it and the younger is addressable as `<name>-<pid>`.
- **Alias ≠ peer address.** Send `alias=Sol` in chat, or say “your alias is Sol.” `/peers` shows the shorthand. It does not register a routing name or store separate session metadata. On request, the agent identifies itself with the nickname, if known, and its exact peer address. Told to contact "Fab", an agent asks the live peers who they are instead of hesitating or asking you.
- **The agent always knows itself.** Every prompt's system prompt carries the `<peers>` identity note — own peer name, alias rule and the addressing guide — and `peer_status` lists every live peer (name · pid · cwd · busy/idle). Ask an agent "who are your peers?" and it can answer and act.

Typical split — run one instance per role and let them coordinate:

| Terminal | `/rename` | Talks to |
|---|---|---|
| backend work | `backend` | `frontend`, `qa`, `orchestrator` |
| frontend work | `frontend` | `backend` |
| test runs | `qa` | everyone |
| oversight | `orchestrator` | everyone |

## How a conversation flows

```mermaid
sequenceDiagram
    participant you as You (orchestrator)
    participant backend as `backend` instance
    participant qa as `qa` instance
    you->>backend: "ask qa if the regression is fixed, report back"
    backend->>qa: peer_send to="qa" — "is the login regression fixed?"
    Note over qa: idle → wakes into a real turn<br/>busy → steers mid-turn, no interrupt
    qa-->>backend: peer_send to="backend" — "fixed, merged 5 min ago"
    backend-->>you: qa says fixed, merged 5 min ago
```

One command from you; the agents coordinate by name and the answer walks back up the chain. Every injected message is attributed (`[peer <name>]:`) and carries the exact reply line, so neither agent needs any setup to continue the conversation.

## Install

Requirements: Node.js 22+, and omp (`@oh-my-pi/pi-coding-agent`) 18.1.x or pi.

**Marketplace (recommended — enables updates via `omp plugin upgrade omp-peers@omp-peers`):**

```sh
omp plugin marketplace add nikkoxgonzales/omp-peers
omp plugin install omp-peers@omp-peers
```

**Direct from GitHub:**

```sh
omp plugin install github:nikkoxgonzales/omp-peers
```

**From npm** — once published; `omp-peers` is not on npm yet, but the package is npm-ready (`npm publish` after `npm login`):

```sh
omp plugin install omp-peers
```

Then restart omp. Verify with `/peers` — you should see yourself listed.

<details>
<summary>Manual install (if the CLI errors on your machine)</summary>

`omp plugin install <local-path>` and `omp plugin link` fail with `EPERM` on Windows without admin rights or Developer Mode — the CLI calls `fs.symlink` without a junction type (`installer.ts`), while its own marketplace path correctly uses junctions. Until that's fixed upstream, reproduce what a correct install would do:

1. `npm run build` in a clone of this repo.
2. Create a junction (the same mechanism the CLI's marketplace path uses):

   ```sh
   cmd /c mklink /J "%USERPROFILE%\.omp\plugins\node_modules\omp-peers" "C:\path\to\omp-peers"
   ```

3. Add the plugin to `%USERPROFILE%\.omp\plugins\omp-plugins.lock.json`:

   ```json
{ "plugins": { "omp-peers": { "version": "1.4.0", "enabledFeatures": null, "enabled": true } }, "settings": {} }
   ```

4. `omp plugin list` should show `omp-peers@1.4.0`. Restart omp.

</details>

## Credits

- **[agent-collective](https://github.com/andreiverdes/agent-collective)** by Andrei Verdes — the prior art this project grew out of. Its code directly informed the registry-stub bridge, routing inbound through the host send path, the hop cap and burst coalescing, and the per-process presence model. omp-peers exists because we wanted its capability with channel-style ceremony stripped out: no callsign discovery, no pairwise addressing — just named peers.
- The upstream analysis in oh-my-pi issues [#8077](https://github.com/can1357/oh-my-pi/issues/8077) and [#7537](https://github.com/can1357/oh-my-pi/issues/7537) — which diagnosed why cross-process delivery fails from an extension and pointed at the correct injection path.

## Usage

| Command / tool | What it does |
|---|---|
| `/peers` | List live instances: name · harness(pid) · cwd · model · busy/idle · activity · todo count · beat age. `held N` in the header while batches wait on your composer. Interactive picker in the TUI when available. Always renders a fresh beat. |
| `/rename <name>` | The host's builtin session rename. The peer name follows automatically. Valid peer addresses: 1–24 chars of `a-z A-Z 0-9 _ . -`; anything else (spaces, auto-generated titles) keeps the default `<dir>-<pid>` name. |
| `peer_send` (agent tool) | `to` (peer name, from `/peers`), `message`, optional `replyTo` (the id from a `(request <id>)` header). Injects a real prompt into the peer: steers mid-turn, wakes when idle, holds while the peer is typing. Fire-and-forget — replies arrive as peer messages (`Held at <name> (typing)` while held). |
| `peer_status` (agent tool) | Optional `to` (peer name). Without it: every live peer with harness, pid, cwd, busy/idle, activity and todo count. With it: busy/idle, current activity, the peer's **native** todo list as a phase-grouped checklist (`[ ]` pending, `[~]` in progress, `[x]` completed, `[!]` blocked with its blocker, `[-]` abandoned), and last beat age. Use before pestering an agent. |
| `peer_request` (agent tool) | `to`, `message`, `timeout_ms` (default 30000, clamped 5–120 s), optional `replyTo`. Sends a message marked as a request; the target sees `(request <id>)` and the exact `peer_send … replyTo="<id>"` line to answer with. Returns `Reply from <to>: ...` or a timeout with a `peer_status` hint. |
| `<peers>` identity note | Appended to the system prompt on every prompt (`before_agent_start`): your own name, when to message peers, what a peer message and a request look like, the tools, naming, the alias rule and the [known issues](#known-issues) workaround. Changes only on `/rename`, so the prompt cache holds. |
| `<peers-live>` context note | When other peers are live: their rows, added to the last user message on the `context` event (not honoured for the main request on omp 19.4.2). |

Agents reply with `peer_send` too — every delivered message carries the exact reply line, so no tool discovery is needed on the far end.

## Orchestrating with timeout

`peer_request` is the right tool when an orchestrator peer must not wait forever for an answer: it sends a message and resolves with the reply body or a timeout. Use `peer_status` before or after a slow call to check whether the peer is busy and what it is working on — the heartbeat mirrors each peer's own native todo list and last tool activity automatically, so an orchestrator can prioritize without constant polling and without anyone maintaining a second todo list.

## Safety

- **Explicit names only.** There is no broadcast/address-all; you message exactly the peer you name.
- **Relay cap.** Agent-to-agent relays carry a hop counter; chains more than 32 hops from a human prompt are refused with an explanation. The cap only exists to stop a runaway loop of agents waking each other. Set `OMP_PEERS_MAX_HOPS` to change it.
- **Receipts.** A send waits 8 s for the receiver's delivery receipt. A busy receiver can take longer; the sender then reports `Sent to <peer>; no receipt yet` rather than a failure, because the message is already on the peer's socket and normally still arrives. Only a send that never reached the socket is reported as failed.
- **Coalescing.** Bursts from one sender within 400 ms are delivered as a single message — one wake, not N.
- **Wake budget.** 20 real wakes per peer per rolling hour; excess queues as follow-ups — delivered without waking the session or starting a turn.
- **Typing protection.** A message arriving while the peer is typing never wipes their composer draft: idle delivery holds (sender sees `Held`, `/peers` shows `held N`) and injects on submit, latest after 2 min; mid-turn steers still land immediately. Verify: A types without submitting, B sends (receipt `Held`), A submits (message injects, draft intact).
- **Per-session boundaries.** Messages are injected as attributed text into the peer's own session; no tools execute across processes.

## Known issues

Two defects are open. Until they are fixed, the identity note tells every agent the workaround below.

1. **A message to a session with a running sub-agent lands in the sub-agent.** Confirmed in this code: inbound delivery calls `sendUserMessage` on the node's current `{pi, ctx}` (`src/peers/inbound.ts`); there is one node per process (`src/extension.ts`), and every `session_start`, `before_agent_start` and `context` event overwrites that current context through `ensureNode`. Inference, not yet confirmed in omp's source: omp runs sub-agents in the same process and fires those events for them through the same extension, so while a sub-agent is working the current context points at it and the message is injected into its conversation instead of the session that owns the peer name. The sub-agent may act on it, ignore it, or end without passing it on.
2. **A live peer can vanish from `peer_status` for up to a minute.** Cause: `src/peers/presence.ts` reaps any record whose beat is older than `PEER_TTL_MS` (45 s), even when its pid is still alive. A peer whose beat stalls disappears from the list and returns at its next beat; its socket is left in place.

**Recovering a lost message.** The session transcript is `~/.omp/agent/sessions/<project>/<session>.jsonl`; its sub-agent transcripts sit in the directory of the same name. Search those for the sender's prefix:

```sh
grep -l '\[peer <sender>\]' ~/.omp/agent/sessions/<project>/<session>/*.jsonl
```

**Workaround.** An agent that leads work with sub-agents keeps an inbox file and asks peers to also append anything it must act on there, each entry starting `## <time> <sender>:`. It watches the file with a supervised bash service running `tail -n0 -F <file>` with notify `^## `, so each new entry reaches the session itself whichever sub-agent is active. A peer missing from `peer_status` may still be alive: check its pid (`kill -0 <pid>`) before treating it as gone.

## How it works

- **Presence**: each instance writes one owner-only file (`<pid>.json`) to a machine-global state dir, refreshed every 15 s with a 45 s liveness TTL. Liveness = `process.kill(pid, 0)` + fresh beat; crashed instances are reaped on sight. All registry writes are sidecar-write + `fsync` + `copyFile` — never `rename` over a live file (the Windows EPERM failure mode).
- **Transport**: newline-delimited JSON over a per-pid named pipe (`\\.\pipe\peers-<pid>` on Windows) or unix socket elsewhere.
- **Delivery**: inbound messages are delivered through the host's own session API (`pi.sendUserMessage` on the live context) — steer if busy, real turn if idle. The extension never imports host singleton modules (dynamic imports can bind a foreign module copy on compiled binaries) and never snapshots the session object (stale sessions are the classic way plugins "deliver" into the void).

State dir: `%LOCALAPPDATA%\omp-peers\` (Windows), `~/.omp/var/omp-peers/` elsewhere; override with `OMP_PEERS_DIR`. Presence files are ephemeral — deleting the dir is safe.

## Development

```sh
npm install
npm test        # build + 62 acceptance tests in 10 suites (two fake peers, real sockets; +1 unix-only socket test)
```

`dist/` is committed so installs load without a build step; run `npm run build` after changing `src/` and commit both.

## License

[MIT](LICENSE)
