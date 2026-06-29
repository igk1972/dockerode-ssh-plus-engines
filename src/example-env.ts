import Docker from 'dockerode'
import { engine, host, port, username, keyPath } from './config.ts'

// Example: let docker-modem read the connection straight from the environment, like
// the docker / podman CLIs do — CONTAINER_HOST / CONTAINER_SSHKEY (podman) or
// DOCKER_HOST (docker). If none is set yet, derive it from .env so that
// `new Docker()` needs no arguments at all.
if (!process.env.CONTAINER_HOST && !process.env.DOCKER_HOST) {
  const variable = engine === 'podman' ? 'CONTAINER_HOST' : 'DOCKER_HOST'
  process.env[variable] = `ssh://${username}@${host}:${port}`
  if (keyPath) process.env.CONTAINER_SSHKEY = keyPath
}

const docker = new Docker()

const containers = await docker.listContainers()

for (const { Names, Image } of containers) {
  console.log(Names.at(0)?.slice(1), '=>', Image || '-')
}
