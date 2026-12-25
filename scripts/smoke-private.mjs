import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { release } = JSON.parse(readFileSync('private/current.json'))
const url = 'http://localhost:8787/v1/dictionary/'
const headers = {
  Origin: 'http://localhost:3000',
  'Content-Type': 'application/json',
}
async function send(path, body) {
  const response = await fetch(url + path, {
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    headers,
  })
  assert.equal(response.status, 200)
  assert.equal(
    response.headers.get('access-control-allow-origin'),
    headers.Origin,
  )
  if (path === 'session')
    headers.Cookie = response.headers.get('set-cookie').split(';')[0]
  const result = await response.json()
  if (path !== 'session') assert.equal(result.release, release)
  return result
}
await send('session', {})
for (const q of [
  'sad',
  'poor',
  'very poor',
  'গরিব',
  'দুখী',
  '◌ঁ',
  'bird',
  'water',
  'unhappy',
  'sadness',
]) {
  const { items } = await send('search', { q, direction: 'auto' })
  console.log(q, items.map((i) => i.headword + ' ' + i.match).join(', '))
  assert.ok(items.length && items.length <= 10)
  if (q === 'poor') {
    assert.equal(items[0].headword, 'গরীব')
    assert.ok(
      items.some((i) => i.headword === 'অতি গরিব' && i.match === 'token'),
    )
  }
  if (q === 'very poor') assert.equal(items[0].headword, 'অতি গরিব')
  if (q === 'sad') {
    for (const word of ['দুখী', 'দুখিত', 'দুখিয়া'])
      assert.ok(
        items.some((i) => i.headword === word && i.match === 'equivalent'),
      )
    assert.ok(items.some((i) => i.headword === 'দুখা' && i.match === 'token'))
  }
  const { entry } = await send('entries/' + items[0].id)
  assert.equal(entry.id, items[0].id)
  assert.ok(entry.senses.length)
}
