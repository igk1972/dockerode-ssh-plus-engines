# dockerode over SSH — Bun & Node examples

Minimal examples of talking to a remote **Podman** or **Docker** engine (including
**Docker Swarm**) through [dockerode](https://github.com/apocas/dockerode) over SSH —
working under both **Bun** (primary) and **Node**.

No engine CLI is needed locally: dockerode speaks to the engine's HTTP API, and the
connection is tunnelled over SSH straight to the engine's API socket.

## Why this repo exists (the Bun problem)

dockerode reaches the engine API over HTTP. For `protocol: 'ssh'`, its transport layer
(`docker-modem`) opens the SSH channel through a custom `http.Agent.createConnection`.

**Bun's `node:http` ignores custom `createConnection`** (both the `agent` and the
per-request form), so the stock ssh transport fails under Bun with `FailedToOpenSocket`
/ `ECONNREFUSED`. Bun additionally does not emit the `upgrade` event over a unix socket,
which breaks hijacked endpoints (`exec`, `attach`).

This repo patches `docker-modem` (see [`patches/`](./patches)) so the **standard
dockerode ssh API works unchanged under Bun**:

- The remote engine API socket is forwarded over SSH onto a local unix socket — a direct
  socket-to-socket tunnel, **no remote CLI** (`dial-stdio`) involved — and dockerode is
  pointed at it via `socketPath`.
- Hijacked/upgrade endpoints (`exec`, `attach`) are bridged with a raw HTTP request over
  that socket, returning a full-duplex stream.
- Every socket is `unref()`'d, so one-shot scripts exit on their own.

The patch only changes Bun's code path; under Node, docker-modem's normal ssh transport
is used and is left untouched.

## Setup

```sh
bun install            # applies the patches via package.json "patchedDependencies"
cp .env.example .env   # then edit .env for your host
```

Requires an SSH login to the host (key or ssh-agent) and access to the engine socket
there (typically `root`).

## Configuration — `.env`

| Variable    | Meaning                                             | Default          |
| ----------- | --------------------------------------------------- | ---------------- |
| `ENGINE`    | `podman` or `docker`                                | `podman`         |
| `SSH_HOST`  | host running the engine                             | —                |
| `SSH_PORT`  | SSH port                                            | `22`             |
| `SSH_USER`  | SSH user                                            | `root`           |
| `SSH_KEY`   | private key path (`~` expanded); empty → ssh-agent  | `~/.ssh/id_rsa`  |

Real environment variables override `.env`. Bun loads `.env` automatically; the examples
also load it under Node (`process.loadEnvFile()`).

The engine's API socket path is derived from `ENGINE`
(`podman` → `/var/run/podman/podman.sock`, `docker` → `/var/run/docker.sock`).

## Examples

Each example just lists the running containers as `name => image`.

| File                            | Style                                                                 |
| ------------------------------- | --------------------------------------------------------------------- |
| `src/example-ssh-options.ts`    | Configure explicitly via `new Docker({ protocol: 'ssh', sshOptions })`. |
| `src/example-env.ts`            | Let docker-modem read the connection from the environment; `new Docker()` with no args. |
| `src/config.ts`                 | Shared `.env` loader used by both examples.                           |

Run them:

```sh
bun run src/example-ssh-options.ts     # or: node src/example-ssh-options.ts
bun run src/example-env.ts             # or: node src/example-env.ts
```

`example-env.ts` relies on docker-modem's built-in environment parsing — the same
variables the CLIs use: `CONTAINER_HOST` / `CONTAINER_SSHKEY` for Podman, or
`DOCKER_HOST` for Docker. It derives those from `.env` when they aren't already set, e.g.
`CONTAINER_HOST=ssh://root@your-host:22`.

## What's verified

Tested under Bun against Podman and against a multi-node Docker Swarm:

- **GET / JSON**: version, info, ping, list containers / images / networks / volumes;
  swarm: swarmInspect, nodes, services, tasks, secrets, configs; inspects.
- **Streaming**: container logs (incl. `follow`), stats (incl. `stream`), events;
  swarm service logs.
- **Hijack / upgrade**: `exec` (including interactive stdin) and `attach`, against both
  Podman and a real `dockerd`.

## The patches

Applied automatically by `bun install` (declared in `package.json` →
`patchedDependencies`):

- `patches/docker-modem@5.0.7.patch`
  1. Adds the Bun ssh → local-unix-socket bridge (`createSshBridge`).
  2. Adds the Bun hijack bridge for `exec` / `attach` (`buildHijackBridge`).
- `patches/@types%2Fdockerode@3.3.47.patch`, `patches/@types%2Fdocker-modem@3.0.6.patch`
  Add the `engine: 'podman' | 'docker'` option to the type definitions.

## Caveats

- The API socket path assumes the standard system-wide location per engine; override with
  `sshOptions.socketPath` for rootless / non-default setups.
- Podman's `/system/df` (`docker.df()`) is very slow / hangs **on the engine side** — this
  is unrelated to the bridge (it reproduces with raw socket access, under both runtimes).
- Under Node, the ssh path still uses docker-modem's `<engine> system dial-stdio`
  (a remote CLI invocation); only Bun uses the pure socket forward.

## Requirements

- [Bun](https://bun.sh) (primary) or Node 22+ (for `.env` + TypeScript execution).
- SSH access to a host running Podman or Docker.
