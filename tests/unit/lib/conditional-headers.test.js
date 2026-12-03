'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const {
  isValidETag,
  isValidHttpDate,
  normalizeRequestHeaders,
  normalizeResponseHeaders
} = require('../../../lib/conditional-headers')

describe('conditional-headers', () => {
  describe('isValidETag', () => {
    it('accepts quoted, weak and bare tags as well as the wildcard', () => {
      for (const value of ['"asdf"', 'W/"asdf"', '123', '*', '"0"']) {
        assert.strictEqual(isValidETag(value), true)
      }
    })

    it('rejects empty and non-string values', () => {
      for (const value of ['', undefined, null, 0, false]) {
        assert.strictEqual(isValidETag(value), false)
      }
    })
  })

  describe('isValidHttpDate', () => {
    it('accepts parseable http dates, including the epoch', () => {
      const epoch = new Date(0).toUTCString()
      for (const value of [epoch, new Date().toUTCString(), '2013-09-13']) {
        assert.strictEqual(isValidHttpDate(value), true)
      }
    })

    it('rejects empty, whitespace and unparsable values', () => {
      for (const value of ['', '   ', 'Invalid Date', 'not-a-date', undefined, null]) {
        assert.strictEqual(isValidHttpDate(value), false)
      }
    })
  })

  describe('normalizeRequestHeaders', () => {
    it('drops empty or malformed conditional headers', () => {
      const normalized = normalizeRequestHeaders({
        'if-none-match': '',
        'if-modified-since': 'not-a-date',
        'cache-control': 'no-cache'
      })
      assert.deepStrictEqual(normalized, { 'cache-control': 'no-cache' })
    })

    it('keeps valid conditional headers', () => {
      const headers = {
        'if-none-match': '"123"',
        'if-modified-since': new Date(0).toUTCString()
      }
      assert.deepStrictEqual(normalizeRequestHeaders(headers), headers)
    })

    it('does not mutate the original header object', () => {
      const headers = { 'if-none-match': '' }
      normalizeRequestHeaders(headers)
      assert.deepStrictEqual(headers, { 'if-none-match': '' })
    })
  })

  describe('normalizeResponseHeaders', () => {
    it('drops malformed validator fields but keeps unrelated headers', () => {
      const normalized = normalizeResponseHeaders({
        etag: '',
        'last-modified': 'Invalid Date',
        'content-type': 'application/json'
      })
      assert.deepStrictEqual(normalized, { 'content-type': 'application/json' })
    })

    it('keeps non-empty legacy etags so matching remains the callers choice', () => {
      const headers = { etag: '"undefined"' }
      assert.deepStrictEqual(normalizeResponseHeaders(headers), headers)
    })

    it('keeps valid validator fields', () => {
      const headers = {
        etag: '"123"',
        'last-modified': new Date(0).toUTCString()
      }
      assert.deepStrictEqual(normalizeResponseHeaders(headers), headers)
    })

    it('does not mutate the original header object', () => {
      const headers = { 'last-modified': 'Invalid Date' }
      normalizeResponseHeaders(headers)
      assert.deepStrictEqual(headers, { 'last-modified': 'Invalid Date' })
    })
  })
})
