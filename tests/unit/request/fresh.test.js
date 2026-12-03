'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const context = require('../../utils/context')

describe('ctx.fresh', () => {
  describe('the request method is not GET and HEAD', () => {
    it('should return false', () => {
      const ctx = context()
      ctx.req.method = 'POST'
      assert.strictEqual(ctx.fresh, false)
    })
  })

  describe('the response is non-2xx', () => {
    it('should return false', () => {
      const ctx = context()
      ctx.status = 404
      ctx.req.method = 'GET'
      ctx.req.headers['if-none-match'] = '123'
      ctx.set('ETag', '123')
      assert.strictEqual(ctx.fresh, false)
    })
  })

  describe('the response is 2xx', () => {
    describe('and etag matches', () => {
      it('should return true', () => {
        const ctx = context()
        ctx.status = 200
        ctx.req.method = 'GET'
        ctx.req.headers['if-none-match'] = '123'
        ctx.set('ETag', '123')
        assert.strictEqual(ctx.fresh, true)
      })
    })

    describe('and etag does not match', () => {
      it('should return false', () => {
        const ctx = context()
        ctx.status = 200
        ctx.req.method = 'GET'
        ctx.req.headers['if-none-match'] = '123'
        ctx.set('ETag', 'hey')
        assert.strictEqual(ctx.fresh, false)
      })
    })

    describe('and conditional headers contain bad data', () => {
      it('should treat an empty if-none-match as a missing header', () => {
        const ctx = context()
        ctx.status = 200
        ctx.req.method = 'GET'
        ctx.req.headers['if-none-match'] = ''
        ctx.set('ETag', '"123"')
        assert.strictEqual(ctx.fresh, false)
        // normalization is scoped to the comparison only
        assert.strictEqual(ctx.req.headers['if-none-match'], '')
      })

      it('should treat an unparsable if-modified-since as missing', () => {
        const ctx = context()
        ctx.status = 200
        ctx.req.method = 'GET'
        ctx.req.headers['if-modified-since'] = 'not-a-date'
        ctx.set('Last-Modified', new Date().toUTCString())
        assert.strictEqual(ctx.fresh, false)
        assert.strictEqual(ctx.req.headers['if-modified-since'], 'not-a-date')
      })

      it('should let previously cached malformed responses expire', () => {
        const ctx = context()
        ctx.status = 200
        ctx.req.method = 'GET'
        // client cached the placeholder validator from a legacy response
        ctx.req.headers['if-none-match'] = '"undefined"'
        ctx.req.headers['if-modified-since'] = new Date(Date.now() - 1000).toUTCString()
        // the current response no longer carries validators of that shape
        ctx.set('Last-Modified', 'Invalid Date')
        assert.strictEqual(ctx.fresh, false)
        // outgoing headers are never mutated by the comparison
        assert.strictEqual(ctx.response.get('Last-Modified'), 'Invalid Date')
      })

      it('should still match valid validators after normalization', () => {
        const ctx = context()
        ctx.status = 200
        ctx.req.method = 'GET'
        ctx.req.headers['if-none-match'] = '"123"'
        ctx.set('ETag', '"123"')
        assert.strictEqual(ctx.fresh, true)
      })
    })
  })
})
