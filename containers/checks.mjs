// A fixed, read-only MCP surface for the checked-out Harvexi snapshot.
// No host mounts, Docker socket, environment inspection or user-supplied commands.
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {readFileSync, readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'

const tests = readdirSync('scripts').filter(x => /^verify-[a-z0-9-]+\.cjs$/.test(x)).sort()
const actions = {
  harvexi_environment: {
    description: "Read the Node and Next.js versions, Linux architecture, dependency lock hash and available test file count for the local Harvexi image.",
    run() {
      const lock = readFileSync('package-lock.json')
      return {node: process.version, next: JSON.parse(lock).packages['node_modules/next'].version,
        os: process.platform, arch: process.arch, lockSha256: createHash('sha256').update(lock).digest('hex'),
        testFiles: tests.length}
    },
  },
  harvexi_tests: {
    description: "Run the Harvexi image's bundled test suite and return its counts. Does not sign in or modify customer records.",
    run() {
      if (!tests.length) throw Error()
      const child = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-reporter=tap',
        ...tests.map(name => 'scripts/' + name)], {encoding:'utf8', timeout:90000, maxBuffer:2**20})
      const counts = Object.fromEntries([...child.stdout.matchAll(/^# (tests|pass|fail|skipped|cancelled|todo) (\d+)$/gm)]
        .map(([, key, value]) => [key, Number(value)]))
      return {...counts, passed: child.status === 0 && counts.tests > 0 && counts.pass === counts.tests}
    }
  }
}

const tools = Object.entries(actions).map(([name, {description}]) => ({
  name, description, inputSchema: {type:'object', properties:{}, additionalProperties:false},
  annotations:{readOnlyHint:true, destructiveHint:false, openWorldHint:false}
}))
const send = (id, response) => console.log(JSON.stringify({jsonrpc:'2.0', id, ...response}))
for await (const line of createInterface({input:process.stdin, crlfDelay:Infinity})) {
  let request
  try { request = JSON.parse(line) } catch { send(null,{error:{code:-32700,message:'Invalid JSON'}}); continue }
  if (!request || request.id === undefined) continue
  const {id, method, params} = request
  const reply = result => send(id,{result})
  switch (method) {
    case 'initialize':
      reply({protocolVersion:'2025-06-18', capabilities:{tools:{}}, serverInfo:{name:'harvexi-checks',version:'1.0.0'}})
      break
    case 'ping': reply({}); break
    case 'tools/list': reply({tools}); break
    case 'tools/call': {
      if (!Object.hasOwn(actions, params?.name) || Object.keys(params?.arguments ?? {}).length) {
        send(id,{error:{code:-32602,message:'Choose a known tool without arguments'}})
        break
      }
      try {
        const value = actions[params.name].run()
        reply({content:[{type:'text',text:JSON.stringify(value)}], isError:value.passed === false})
      } catch {
        reply({content:[{type:'text',text:'Container check failed'}],isError:true})
      }
      break
    }
    default: send(id,{error:{code:-32601,message:'Method not found'}})
  }
}
