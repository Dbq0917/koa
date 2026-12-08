'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { PassThrough } = require('node:stream')
const zlib = require('node:zlib')
const fs = require('node:fs')
const response = require('../../utils/context').response

describe('response entity header single exit', () => {
  it('recomputes Content-Length on every finite body replacement', () => {
    const res = response()

    res.body = 'a'.repeat(5000)
    assert.equal(Number(res.header['content-length']), 5000)

    res.body = 'short'
    assert.equal(Number(res.header['content-length']), 5)

    res.body = Buffer.from('buffer body')
    assert.equal(Number(res.header['content-length']), Buffer.byteLength('buffer body'))

    res.body = { hello: 'world' }
    assert.equal(Number(res.header['content-length']), 17)
    assert.equal(res.header['content-type'], 'application/json; charset=utf-8')
  })

  it('removes the stale length when a string is replaced by a ReadableStream', () => {
    const res = response()

    res.body = 'hello'
    assert.equal(res.length, 5)

    res.body = new ReadableStream()
    assert.equal(res.header['content-length'], undefined)
  })

  it('removes the stale length when a string is replaced by a Response without one', () => {
    const res = response()

    res.body = 'hello'
    assert.equal(Number(res.header['content-length']), 5)

    res.body = new Response('different body', { headers: { 'Content-Type': 'text/plain' } })
    assert.equal(res.header['content-length'], undefined)
    assert.equal(res.header['content-type'], 'text/plain')
  })

  it('keeps a Content-Length supplied by the new Response', () => {
    const res = response()

    res.body = 'previous long entity'
    res.body = new Response('hello', { headers: { 'Content-Length': '5' } })

    assert.equal(res.header['content-length'], '5')
  })

  it('sweeps encoding and length copied from a previous Response on replacement', () => {
    const res = response()
    const compressed = zlib.gzipSync('compressed upstream payload')

    res.body = new Response(compressed, {
      headers: {
        'Content-Encoding': 'gzip',
        'Content-Length': String(compressed.length),
        'Content-Type': 'text/plain'
      }
    })
    assert.equal(res.header['content-encoding'], 'gzip')

    res.body = 'upstream unavailable'

    assert.equal(res.header['content-encoding'], undefined)
    assert.equal(Number(res.header['content-length']), Buffer.byteLength('upstream unavailable'))
    assert.equal(res.header['content-type'], 'text/plain; charset=utf-8')
  })

  it('drops a lingering Content-Encoding when switching to a JSON body', () => {
    const res = response()

    res.set('Content-Encoding', 'gzip')
    res.body = zlib.gzipSync('x')
    assert.equal(res.header['content-encoding'], 'gzip')

    res.body = { ok: true }

    assert.equal(res.header['content-encoding'], undefined)
    assert.equal(res.header['content-type'], 'application/json; charset=utf-8')
    assert.equal(Number(res.header['content-length']), 11)
  })

  it('keeps compression metadata for a Buffer body that carries it', () => {
    const res = response()
    const compressed = zlib.gzipSync('Hello World')

    res.body = compressed
    res.set('Content-Encoding', 'gzip')
    res.set('Content-Length', String(compressed.length))

    assert.equal(res.header['content-encoding'], 'gzip')
    assert.equal(Number(res.header['content-length']), compressed.length)
    assert.deepEqual(zlib.gunzipSync(res._body), Buffer.from('Hello World'))
  })

  it('preserves an explicit Transfer-Encoding and omits length for a finite string', () => {
    const res = response()

    res.set('Transfer-Encoding', 'chunked')
    res.body = 'hello world'

    assert.equal(res.get('Content-Length'), undefined)
    assert.equal(res.get('Transfer-Encoding'), 'chunked')
  })

  it('preserves an explicit length when the same stream is assigned twice', () => {
    const res = response()
    const stream = new PassThrough()
    const size = fs.statSync('package.json').size

    res.length = size
    res.body = stream
    res.body = stream

    assert.equal(Number(res.header['content-length']), size)
    assert.equal(stream.destroyed, false)
  })

  it('removes a tracked length when replacing one stream with another', () => {
    const res = response()

    res.length = 1234
    res.body = new PassThrough()
    res.body = new PassThrough()

    assert.equal(res.header['content-length'], undefined)
  })

  it('clears all entity headers when the body becomes null', () => {
    const res = response()

    res.set('Content-Encoding', 'gzip')
    res.body = Buffer.from([1, 2, 3])
    assert.ok(res.header['content-type'])
    assert.ok(res.header['content-length'])

    res.body = null

    assert.equal(res.header['content-type'], undefined)
    assert.equal(res.header['content-length'], undefined)
    assert.equal(res.header['transfer-encoding'], undefined)
    assert.equal(res.header['content-encoding'], undefined)
  })

  it('leaves unrelated headers untouched across replacements', () => {
    const res = response()

    res.set('X-Upstream', 'example')
    res.body = 'text entity'
    res.body = { structured: true }

    assert.equal(res.header['x-upstream'], 'example')
  })

  it('describes the same payload correctly for text and JSON representations', () => {
    const payload = JSON.stringify({ id: 1, name: 'Item 0' })

    const textResponse = response()
    textResponse.body = payload
    assert.equal(textResponse.header['content-type'], 'text/plain; charset=utf-8')
    assert.equal(Number(textResponse.header['content-length']), Buffer.byteLength(payload))

    const jsonResponse = response()
    jsonResponse.body = JSON.parse(payload)
    assert.equal(jsonResponse.header['content-type'], 'application/json; charset=utf-8')
    assert.equal(Number(jsonResponse.header['content-length']), Buffer.byteLength(payload))
  })

  it('sets the literal null length when a JSON content type is active', () => {
    const res = response()

    res.type = 'json'
    res.body = null

    assert.strictEqual(res.body, 'null')
    assert.equal(res.header['content-type'], 'application/json; charset=utf-8')
    assert.equal(Number(res.header['content-length']), 4)
  })
})
