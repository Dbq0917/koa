'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const response = require('../../utils/context').response

describe('res.lastModified', () => {
  it('should set the header as a UTCString', () => {
    const res = response()
    const date = new Date()
    res.lastModified = date
    assert.strictEqual(res.header['last-modified'], date.toUTCString())
  })

  it('should work with date strings', () => {
    const res = response()
    const date = new Date()
    res.lastModified = date.toString()
    assert.strictEqual(res.header['last-modified'], date.toUTCString())
  })

  it('should get the header as a Date', () => {
    // Note: Date() removes milliseconds, but it's practically important.
    const res = response()
    const date = new Date()
    res.lastModified = date
    assert.strictEqual((res.lastModified.getTime() / 1000), Math.floor(date.getTime() / 1000))
  })

  describe('when lastModified not set', () => {
    it('should get undefined', () => {
      const res = response()
      assert.strictEqual(res.lastModified, undefined)
    })
  })

  describe('when assigned null or undefined', () => {
    it('should remove the header instead of throwing', () => {
      const res = response()
      const date = new Date()
      res.lastModified = date
      assert.strictEqual(res.has('Last-Modified'), true)

      assert.doesNotThrow(() => {
        res.lastModified = undefined
      })
      assert.strictEqual(res.has('Last-Modified'), false)
      assert.strictEqual(res.lastModified, undefined)

      res.lastModified = date
      res.lastModified = null
      assert.strictEqual(res.has('Last-Modified'), false)
    })
  })

  describe('when assigned an invalid date', () => {
    it('should treat an unparsable date string as missing', () => {
      const res = response()
      res.lastModified = 'not-a-date'
      assert.strictEqual(res.has('Last-Modified'), false)
      assert.strictEqual(res.header['last-modified'], undefined)
      assert.strictEqual(res.lastModified, undefined)
    })

    it('should treat an invalid Date instance as missing', () => {
      const res = response()
      res.lastModified = new Date('not-a-date')
      assert.strictEqual(res.has('Last-Modified'), false)
      assert.strictEqual(res.lastModified, undefined)
    })

    it('should treat non-date values as missing instead of throwing', () => {
      const res = response()
      assert.doesNotThrow(() => {
        res.lastModified = 0
      })
      assert.strictEqual(res.has('Last-Modified'), false)

      res.lastModified = { foo: 1 }
      assert.strictEqual(res.has('Last-Modified'), false)
    })
  })
})
