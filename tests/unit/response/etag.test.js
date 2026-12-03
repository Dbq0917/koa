'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const response = require('../../utils/context').response

describe('res.etag=', () => {
  it('should not modify an etag with quotes', () => {
    const res = response()
    res.etag = '"asdf"'
    assert.strictEqual(res.header.etag, '"asdf"')
  })

  it('should not modify a weak etag', () => {
    const res = response()
    res.etag = 'W/"asdf"'
    assert.strictEqual(res.header.etag, 'W/"asdf"')
  })

  it('should add quotes around an etag if necessary', () => {
    const res = response()
    res.etag = 'asdf'
    assert.strictEqual(res.header.etag, '"asdf"')
  })

  it('should remove the header when assigned null or undefined', () => {
    const res = response()
    res.etag = '"asdf"'
    assert.strictEqual(res.has('ETag'), true)

    res.etag = undefined
    assert.strictEqual(res.has('ETag'), false)
    assert.strictEqual(res.etag, undefined)

    res.etag = '"asdf"'
    res.etag = null
    assert.strictEqual(res.has('ETag'), false)
  })

  it('should remove the header when assigned an empty string', () => {
    const res = response()
    res.etag = '"asdf"'
    res.etag = ''
    assert.strictEqual(res.has('ETag'), false)
    assert.strictEqual(res.header.etag, undefined)
  })

  it('should not serialize nullish values into a quoted placeholder', () => {
    const res = response()
    res.etag = undefined
    assert.notStrictEqual(res.header.etag, '"undefined"')
    assert.strictEqual(res.header.etag, undefined)
  })

  it('should keep falsy but valid values', () => {
    const res = response()
    res.etag = 0
    assert.strictEqual(res.header.etag, '"0"')
  })
})

describe('res.etag', () => {
  it('should return etag', () => {
    const res = response()
    res.etag = '"asdf"'
    assert.strictEqual(res.etag, '"asdf"')
  })
})
