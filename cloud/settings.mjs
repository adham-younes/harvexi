// Plain Node, no dependencies. Only --aws and --sync read AWS. Neither writes to AWS.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { fileURLToPath } from 'node:url'

const web = fileURLToPath(new URL('../web/', import.meta.url))
const snapshot = new URL('harvexi.json', import.meta.url)
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const cfg = JSON.parse(read('../web/amplify.jsonc'))
const keys = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY']
const region = 'eu-north-1'
const mode = process.argv[2] || '--check'
function requireMatch(condition, message) {
  if (!condition) {
    console.error(message)
    process.exit(1)
  }
}
requireMatch(['--check', '--require-env', '--aws', '--sync'].includes(mode), 'Use --check, --require-env, --aws or --sync.')
requireMatch(cfg.name === 'harvexi', 'Unexpected application.')
const nodeVersion = read('../.nvmrc').trim()
requireMatch(read('../Dockerfile').includes('FROM node:' + nodeVersion + '-'), 'Docker and .nvmrc differ.')
const digest = values => createHash('sha256').update(keys.map(k => values[k]).join('\n')).digest('hex')

function aws(...args) {
  const r = spawnSync('aws', ['amplifygen3', ...args], {
    cwd: web, encoding: 'utf8', timeout: 60000,
    env: {...process.env, AWS_REGION: region, AWS_DEFAULT_REGION: region, AWS_PAGER: '', NO_COLOR: '1'}
  })
  requireMatch(r.status === 0, 'Could not read Amplify Gen 3 ' + args.slice(0,2).join(' ') + '. Check your local AWS profile.')
  return r.stdout.trim()
}

function readLive() {
  const app = aws('app', 'get')
  const field = name => app.split(/\r?\n/).find(line => line.trimStart().startsWith(name + ':'))?.split(':').slice(1).join(':').trim()
  requireMatch(field('App name') === cfg.name && field('Status') === 'READY', 'Unexpected AWS app or backend status.')
  const deploy = { install: field('Install command'), build: field('Build command'), output_directory: field('Output dir') }
  requireMatch(isDeepStrictEqual(deploy, cfg.deploy), 'AWS commands differ from web/amplify.jsonc.')
  const domains = aws('domain', 'list').split(/\r?\n/).map(line => line.trim().split(/\s+/))
  const [apex, www, preview] = cfg.backend.auth.trustedOrigins
  const origins = {production: [apex, www], preview: [preview]}
  const hashes = []
  for (const [env, hosts] of Object.entries(origins)) {
    for (const host of hosts) {
      requireMatch(domains.some(([name, stage, status]) => 'https://' + name === host && stage === env && status === 'Active'),
        'Missing or inactive domain in ' + env)
    }
    const rows = aws('var', 'list', '-e', env).split(/\r?\n/)
    const vars = {}
    for (const row of rows) {
      const i = row.indexOf('=')
      const k = row.slice(0, i)
      requireMatch(i > 0 && keys.includes(k) && !(k in vars), 'Review the variable list for ' + env + '. No export performed.')
      vars[k] = row.slice(i+1)
    }
    requireMatch(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(vars[keys[0]]), 'Unexpected Supabase origin.')
    const key = vars[keys[1]] || ''
    let role
    try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role } catch {}
    requireMatch(/^sb_publishable_[\w-]+$/.test(key) || (key.startsWith('eyJ') && role === 'anon'), 'Expected a browser key.')
    hashes.push(digest(vars))
  }
  requireMatch(hashes[0] === hashes[1], 'Preview and production browser settings differ. No export performed.')
  // Only a comparison checksum leaves this process, never a variable value.
  return {app: cfg.name, region, root: 'web', deploy, origins, browserVariables: keys, browserPairSha256: hashes[0]}
}

if (mode === '--sync' || mode === '--aws') {
  const live = readLive()
  if (mode === '--sync') writeFileSync(snapshot, JSON.stringify(live, null, 2) + '\n')
  else requireMatch(isDeepStrictEqual(live, JSON.parse(read('harvexi.json'))), 'AWS differs from the saved settings.')
  console.log('AWS preview and production verified. ' + (mode === '--sync' ? 'Updated cloud/harvexi.json.' : 'Snapshot matches.'))
} else {
  const saved = JSON.parse(read('harvexi.json'))
  requireMatch(saved.app === cfg.name && saved.region === region && saved.root === 'web' &&
    isDeepStrictEqual(saved.deploy, cfg.deploy) && isDeepStrictEqual(saved.browserVariables, keys) &&
    isDeepStrictEqual([...saved.origins.production, ...saved.origins.preview], cfg.backend.auth.trustedOrigins),
    'Review the snapshot against web/amplify.jsonc.')
  console.log('Harvexi settings match the repository. Node target ' + nodeVersion + '.')
  if (mode === '--require-env' || keys.some(k => process.env[k])) {
    requireMatch(keys.every(k => process.env[k]) && digest(process.env) === saved.browserPairSha256,
      'Browser settings missing or different from the AWS snapshot.')
    console.log('Both browser settings match the AWS snapshot.')
  } else console.log('Browser settings absent. Offline tests available.')
}
