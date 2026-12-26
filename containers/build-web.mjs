import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const url = readFileSync('/run/secrets/public_url', 'utf8').trim()
const key = readFileSync('/run/secrets/public_anon', 'utf8').trim()
const hash = createHash('sha256').update(url + '\n' + key).digest('hex')
if (hash !== process.env.PUBLIC_CONFIG_HASH) throw Error('Use containers/web.sh to rebuild with the selected public configuration.')
const endpoint = new URL(url)
if (endpoint.origin !== url || !['https:', 'http:'].includes(endpoint.protocol)) throw Error('Expected a public Supabase origin.')
if (!/^sb_publishable_[\w-]+$/.test(key)) {
  let claims
  try { claims = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')) } catch {}
  if (claims?.role !== 'anon') throw Error('Only a browser publishable key or an anon key is accepted.')
}
execFileSync('npm', ['run', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, NEXT_PRIVATE_STANDALONE: '1', CIRCLE_NODE_TOTAL: '2',
    NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key,
    NODE_OPTIONS: '--max-old-space-size=1840' }
})
