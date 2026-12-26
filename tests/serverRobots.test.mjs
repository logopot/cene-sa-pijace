import test from 'node:test'
import assert from 'node:assert/strict'
import { captureServerRobots } from '../src/utils/serverRobots.js'

// A minimal document: a head with tags that can be listed and removed.
function fakeDocument(contents) {
  const head = []
  const add = (content) => {
    const tag = { content, removed: false, remove() { this.removed = true; const i = head.indexOf(this); if (i >= 0) head.splice(i, 1) } }
    head.push(tag)
    return tag
  }
  contents.forEach(add)
  return { head, add, querySelectorAll: (selector) => (selector === 'meta[name="robots"]' ? [...head] : []) }
}

test('serverRobots: drops the tags that were in the HTML at load, and only those', () => {
  const doc = fakeDocument(['noindex, follow'])
  const server = captureServerRobots(doc, '/price')
  const reactsTag = doc.add('noindex, follow') // put in <head> later by the page itself (React)
  server.drop()
  assert.equal(doc.head.length, 1)
  assert.equal(doc.head[0], reactsTag)
  assert.equal(reactsTag.removed, false)
  assert.equal(server.loadedPath, '/price')
})

test('serverRobots: a later drop never touches tags added after loading, also when it is repeated', () => {
  const doc = fakeDocument(['noindex'])
  const server = captureServerRobots(doc, '/feedback')
  server.drop()
  const a = doc.add('noindex')
  server.drop()
  server.drop()
  assert.deepEqual(doc.head, [a])
})

test('serverRobots: an indexable page (no tag in the HTML) has nothing to drop; no document is no-op', () => {
  const doc = fakeDocument([])
  const server = captureServerRobots(doc, '/')
  const later = doc.add('noindex')
  server.drop()
  assert.equal(later.removed, false)
  const none = captureServerRobots(null, null)
  assert.doesNotThrow(() => none.drop())
  assert.equal(none.loadedPath, null)
})
