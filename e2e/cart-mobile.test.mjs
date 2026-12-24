// Real-browser layout test of the cart. Needs Chrome and a running storefront:
//   BASE_URL=http://localhost:3200 node --test e2e/cart-mobile.test.mjs
// It adds real items to a throwaway cart; it never checks out.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.env.BASE_URL ?? 'http://localhost:3200'
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let chrome, ws, seq = 0
const waiting = new Map()

const send = (method, params = {}) => new Promise((r) => { waiting.set(++seq, r); ws.send(JSON.stringify({ id: seq, method, params })) })
const js = async (code) => (await send('Runtime.evaluate', { expression: code, returnByValue: true })).result?.result?.value
async function until(code, ms = 60000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) if (await js(code).catch(() => false)) return
  throw new Error('timed out: ' + code)
}
async function go(path) {
  await send('Page.navigate', { url: BASE + path })
  await sleep(800)
  await until(`document.readyState === 'complete'`)
  await sleep(1500)
}
const size = (width, height = 800) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
async function add(handle) {
  await go(`/shop/${handle}`)
  await js(`document.querySelectorAll('form fieldset').forEach(f => f.querySelector('button').click())`)
  await until(`[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Add to Cart' && !b.disabled)`)
  await js(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Add to Cart').click()`)
  await sleep(1500)
  await until(`![...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Adding...')`)
}

before(async () => {
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cart-'))}`, 'about:blank'], { stdio: 'ignore' })
  let page
  for (let i = 0; i < 60 && !page; i++) {
    await sleep(500)
    page = await fetch('http://127.0.0.1:9334/json').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null)
  }
  ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d) }
  await send('Page.enable')
  await size(390)
  await add('pickleball-paddle')
  await add('rookas-fc-jersey')
}, { timeout: 240000 })

after(() => { ws?.close(); chrome?.kill() })

for (const width of [320, 360, 390]) {
  test(`cart at ${width}px: nothing runs off the side`, async () => {
    await size(width)
    await go('/cart')
    if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `cart-${width}.png`), Buffer.from((await send('Page.captureScreenshot', { captureBeyondViewport: false })).result.data, 'base64'))
    assert.ok(await js(`document.documentElement.scrollWidth`) <= width, `page is ${await js('document.documentElement.scrollWidth')}px wide`)
    const outside = await js(`[...document.querySelectorAll('ul.divide-y button, ul.divide-y input[type=number]')].filter(e => { const r = e.getBoundingClientRect(); return r.right > ${width} || r.left < 0 }).length`)
    assert.equal(outside, 0, 'every control is on screen')
  })
}

test('cart on desktop keeps each item on one row', async () => {
  await size(1366)
  await go('/cart')
  const oneRow = await js(`[...document.querySelectorAll('ul.divide-y > li')].every(li => {
    const name = li.querySelector('p').getBoundingClientRect(), remove = [...li.querySelectorAll('button')].at(-1).getBoundingClientRect()
    return remove.left > name.right && remove.top < li.querySelectorAll('p')[2].getBoundingClientRect().bottom })`)
  assert.ok(oneRow)
})

test('cart at phone width: changing the quantity still works', async () => {
  await size(360)
  await go('/cart')
  const subtotal = `[...document.querySelectorAll('span')].find(s => s.textContent === 'Subtotal')?.nextElementSibling?.textContent`
  const was = await js(subtotal)
  // follow one line by id: the cart may reorder its items after an update
  const line = await js(`document.querySelector('input[name=line_id]').value`)
  const qty = `document.querySelector('input[value="${line}"]').form.querySelector('input[name=quantity]')`
  const next = String(Number(await js(`${qty}.value`)) + 1)
  await js(`(() => { const i = ${qty}; i.value = '${next}'; i.form.requestSubmit() })()`)
  await until(`${subtotal} !== ${JSON.stringify(was)}`)
  await go('/cart')
  assert.equal(await js(`${qty}.value`), next)
})
