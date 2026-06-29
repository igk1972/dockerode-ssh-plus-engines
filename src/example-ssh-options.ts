import Docker from 'dockerode'
import { engine, host, port, username, sshAuth } from './config.ts'

// Example: configure the connection explicitly through `sshOptions`.
// Under Bun the patched docker-modem bridges the ssh transport over a local unix
// socket automatically; under Node it uses docker-modem's built-in ssh transport.
const docker = new Docker({
  engine,
  protocol: 'ssh',
  sshOptions: { host, port, username, ...sshAuth },
})

const containers = await docker.listContainers()

for (const { Names, Image } of containers) {
  console.log(Names.at(0)?.slice(1), '=>', Image || '-')
}
