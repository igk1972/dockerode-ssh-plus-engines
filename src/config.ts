import { readFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'

// Bun loads .env automatically. Other runtimes (e.g. Node) need an explicit load.
if (!process.versions.bun && existsSync('.env')) {
  process.loadEnvFile()
}

const expandHome = (p: string) => (p.startsWith('~') ? homedir() + p.slice(1) : p)

/** Container engine running on the remote host. */
export const engine = (process.env.ENGINE ?? 'podman') as 'podman' | 'docker'

/** SSH connection to the host that runs the engine. */
export const host = process.env.SSH_HOST ?? 'localhost'
export const port = Number(process.env.SSH_PORT ?? 22)
export const username = process.env.SSH_USER ?? 'root'

/** Path to a private key; when empty the ssh-agent is used instead. */
export const keyPath = process.env.SSH_KEY ? expandHome(process.env.SSH_KEY) : undefined

/** Auth block for dockerode's `sshOptions`: a private key if given, else the ssh-agent. */
export const sshAuth = keyPath
  ? { privateKey: readFileSync(keyPath) }
  : { agent: process.env.SSH_AUTH_SOCK }
