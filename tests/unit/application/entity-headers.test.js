'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { once } = require('node:events')
const zlib = require('node:zlib')
const Koa = require('../../..')

function listen (app) {
  const server = http.createServer(app.callback())
  return new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', () => resolve(server))
    server.on('error', reject)
  })
}

function getRaw (port, path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get(Object.assign({ port, host: '127.0.0.1', path }, options), res => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }))
    })
    req.on('error', reject)
  })
}

describe('entity headers across body replacement (HTTP)', () => {
  it('delivers the full stream after a finite body advertised a stale length', async () => {
    const app = new Koa()
    const expected = 'B'.repeat(3000) + 'C'.repeat(3000)
    app.use(ctx => {
      ctx.body = 'A'.repeat(5000)
      ctx.body = new ReadableStream({
        start (controller) {
          controller.enqueue(Buffer.from('B'.repeat(3000)))
          controller.enqueue(Buffer.from('C'.repeat(3000)))
          controller.close()
        }
      })
    })

    const server = await listen(app)
    try {
      const res = await getRaw(server.address().port, '/')
      assert.equal(res.status, 200)
      assert.equal(res.body.toString(), expected)
      assert.equal(res.headers['content-length'], undefined)
    } finally {
      await new Promise(resolve => server.close(resolve))
    }
  })

  it('delivers a short Response body instead of waiting on the previous length', async () => {
    const app = new Koa()
    app.use(ctx => {
      ctx.body = 'A'.repeat(5000)
      ctx.body = new Response('B'.repeat(123), {
        headers: { 'Content-Type': 'text/plain' }
      })
    })

    const server = await listen(app)
    try {
      const res = await getRaw(server.address().port, '/')
      assert.equal(res.status, 200)
      assert.equal(res.body.toString(), 'B'.repeat(123))
      assert.equal(res.headers['content-length'], undefined)
    } finally {
      await new Promise(resolve => server.close(resolve))
    }
  })

  it('drops the upstream encoding when a prepared entity is replaced by fallback text', async (t) => {
    const payload = 'upstream plaintext payload'
    const compressed = zlib.gzipSync(payload)
    const upstream = http.createServer((req, res) => {
      res.writeHead(200, {
        'Content-Encoding': 'gzip',
        'Content-Length': String(compressed.length),
        'Content-Type': 'text/plain',
        'X-Upstream': 'example'
      })
      res.end(compressed)
    })
    upstream.listen(0, '127.0.0.1')
    t.after(() => {
      upstream.close()
      upstream.closeAllConnections?.()
    })
    await once(upstream, 'listening')
    const upstreamPort = upstream.address().port

    const app = new Koa()
    app.use(async ctx => {
      const prepared = await fetch(`http://127.0.0.1:${upstreamPort}/gzip`)
      // The upstream entity was attached, then the failure/fallback path
      // replaces it with a plain-text error body.
      ctx.body = prepared
      ctx.body = 'upstream unavailable'
    })

    const server = await listen(app)
    t.after(() => server.close())
    const result = await getRaw(server.address().port, '/')

    assert.equal(result.status, 200)
    assert.equal(result.headers['content-encoding'], undefined)
    assert.equal(result.headers['content-length'], String(Buffer.byteLength('upstream unavailable')))
    assert.equal(result.body.toString(), 'upstream unavailable')
    assert.throws(() => zlib.gunzipSync(result.body))
  })

  it('keeps encoding and length for a compressed Response that remains the body', async () => {
    const payload = 'Hello World'
    const compressed = zlib.gzipSync(payload)
    const app = new Koa()
    app.use(ctx => {
      ctx.body = new Response(compressed, {
        headers: {
          'Content-Encoding': 'gzip',
          'Content-Length': String(compressed.length),
          'Content-Type': 'text/plain'
        }
      })
    })

    const server = await listen(app)
    try {
      const result = await getRaw(server.address().port, '/')
      assert.equal(result.status, 200)
      assert.equal(result.headers['content-encoding'], 'gzip')
      assert.equal(Number(result.headers['content-length']), compressed.length)
      assert.equal(zlib.gunzipSync(result.body).toString(), payload)
    } finally {
      await new Promise(resolve => server.close(resolve))
    }
  })

  it('keeps keep-alive framing consistent after a length-to-stream replacement', async () => {
    const app = new Koa()
    app.use(ctx => {
      if (ctx.path === '/swap') {
        ctx.body = 'A'.repeat(5000)
        ctx.body = new ReadableStream({
          start (controller) {
            controller.enqueue(Buffer.from('stream-payload'))
            controller.close()
          }
        })
        return
      }
      ctx.body = 'next response'
    })

    const server = await listen(app)
    const agent = new http.Agent({ keepAlive: true, maxSockets: 1 })
    try {
      const port = server.address().port
      const swapped = await getRaw(port, '/swap', { agent })
      assert.equal(swapped.status, 200)
      assert.equal(swapped.body.toString(), 'stream-payload')

      const next = await getRaw(port, '/next', { agent })
      assert.equal(next.status, 200)
      assert.equal(next.body.toString(), 'next response')
      assert.equal(Number(next.headers['content-length']), Buffer.byteLength('next response'))
    } finally {
      agent.destroy()
      await new Promise(resolve => server.close(resolve))
    }
  })
})
