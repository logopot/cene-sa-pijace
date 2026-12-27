import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { shuffleArray } from '../src/utils/shuffle.js'
import { pickShowcaseMarkets } from '../src/utils/showcaseMarkets.js'

const market = (grad, n) => ({ mesto: `${grad}-${n}`, grad, pijaca: `P${n}` })
const many = (cities, each) => cities.flatMap((grad) => Array.from({ length: each }, (_, n) => market(grad, n)))

test('showcase: 8 different markets, at most 2 of one city, for many seeds', () => {
  const markets = many(['Beograd', 'Novi Sad', 'Niš', 'Kragujevac', 'Subotica', 'Čačak'], 6)
  for (let s = 0; s < 200; s += 1) {
    const picked = pickShowcaseMarkets(markets, `seed-${s}`)
    assert.equal(picked.length, 8)
    assert.equal(new Set(picked.map((m) => m.mesto)).size, 8)
    const perCity = {}
    picked.forEach((m) => { perCity[m.grad] = (perCity[m.grad] ?? 0) + 1 })
    assert.ok(Object.values(perCity).every((n) => n <= 2))
  }
})

test('showcase: the same seed gives the same pick, other seeds other picks; fewer than 8 available is no error', () => {
  const markets = many(['Beograd', 'Novi Sad', 'Niš', 'Kragujevac', 'Subotica'], 4)
  assert.deepEqual(pickShowcaseMarkets(markets, 'a'), pickShowcaseMarkets(markets, 'a'))
  assert.ok(new Set(Array.from({ length: 30 }, (_, s) => pickShowcaseMarkets(markets, `x${s}`).map((m) => m.mesto).join())).size > 5)
  assert.deepEqual(pickShowcaseMarkets([], 'a'), [])
  const few = many(['Beograd', 'Niš'], 5)
  assert.equal(pickShowcaseMarkets(few, 'a').length, 4)
  assert.equal(pickShowcaseMarkets(many(['Beograd'], 1), 'a').length, 1)
})

test('shuffle: the products after shuffling are the same set', () => {
  const items = Array.from({ length: 12 }, (_, n) => ({ id: n }))
  const out = shuffleArray(items, 'seed:drops')
  assert.deepEqual([...out].sort((a, b) => a.id - b.id), items)
})

// The inline script of index.html must put the prerendered cards in exactly the order React's shuffleArray gives.
test('index.html script orders the prerendered cards like shuffleArray with the same seed', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const chunk = html.split('<script>').find((part) => part.includes('window.__loadSeed =')).split('</script>')[0]
  for (const count of [0, 1, 2, 12]) {
    const cards = Array.from({ length: count }, (_, n) => ({ n }))
    const track = { children: [...cards], appendChild(card) { this.children.splice(this.children.indexOf(card), 1); this.children.push(card) } }
    const classes = new Set()
    const fakeMath = Object.create(Math)
    fakeMath.random = () => 0.123456789
    const window = {}
    const document = {
      getElementById: () => ({ getAttribute: () => 'sr' }),
      querySelector: () => track,
      documentElement: { getAttribute: () => null, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } },
    }
    vm.runInNewContext(chunk, { window, document, Math: fakeMath, setTimeout: () => 0 })
    assert.ok(window.__loadSeed)
    assert.equal(window.__dropsOrdered, true)
    assert.ok(classes.has('shuffle-pending'))
    assert.deepEqual(track.children, shuffleArray(cards, `${window.__loadSeed}:drops`))
  }
})

test('index.html script: a page without prerendered content gets a seed and nothing else', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const chunk = html.split('<script>').find((part) => part.includes('window.__loadSeed =')).split('</script>')[0]
  const window = {}
  vm.runInNewContext(chunk, { window, document: { getElementById: () => ({ getAttribute: () => null }) }, Math, setTimeout: () => 0 })
  assert.ok(window.__loadSeed)
  assert.equal(window.__dropsOrdered, undefined)
})
