'use strict'

/**
 * Conditional request header validation.
 *
 * The values carried by `If-None-Match` / `If-Modified-Since` and the
 * `ETag` / `Last-Modified` response headers drive conditional requests.
 * Empty or unparsable values must be treated as missing instead of being
 * compared verbatim, otherwise a placeholder such as `"undefined"` can be
 * echoed back by every resource and treated as a match.
 */

const ETAG_FIELD = 'etag'
const LAST_MODIFIED_FIELD = 'last-modified'
const IF_NONE_MATCH_FIELD = 'if-none-match'
const IF_MODIFIED_SINCE_FIELD = 'if-modified-since'

/**
 * Check whether `value` is a non-empty entity tag. The underlying
 * `fresh` comparison accepts bare tags and the `*` wildcard, so only
 * missing or empty values are treated as absent; syntactic quoting is
 * enforced by the response `ETag` setter instead.
 *
 * @param {*} value
 * @return {boolean}
 * @api private
 */

function isValidETag (value) {
  return typeof value === 'string' && value.length > 0
}

/**
 * Check whether `value` parses into a valid HTTP date. `Date.parse`
 * returns `NaN` for empty strings and unparsable dates such as the
 * `"Invalid Date"` produced by an invalid `Date#toUTCString()` call.
 *
 * @param {*} value
 * @return {boolean}
 * @api private
 */

function isValidHttpDate (value) {
  return typeof value === 'string' && value.trim() !== '' &&
    !Number.isNaN(Date.parse(value))
}

/**
 * Return a shallow copy of request headers with conditional fields
 * dropped when their value is empty or unparsable. The original header
 * object is never mutated; bad input is treated as a missing header.
 *
 * @param {Object} headers
 * @return {Object}
 * @api private
 */

function normalizeRequestHeaders (headers) {
  const normalized = { ...headers }

  if (!isValidETag(normalized[IF_NONE_MATCH_FIELD])) {
    delete normalized[IF_NONE_MATCH_FIELD]
  }

  if (!isValidHttpDate(normalized[IF_MODIFIED_SINCE_FIELD])) {
    delete normalized[IF_MODIFIED_SINCE_FIELD]
  }

  return normalized
}

/**
 * Return a shallow copy of response headers with validator fields
 * dropped when their value is empty or unparsable, so stale or
 * malformed validators never participate in freshness comparisons.
 *
 * @param {Object} headers
 * @return {Object}
 * @api private
 */

function normalizeResponseHeaders (headers) {
  const normalized = { ...headers }

  if (!isValidETag(normalized[ETAG_FIELD])) {
    delete normalized[ETAG_FIELD]
  }

  if (!isValidHttpDate(normalized[LAST_MODIFIED_FIELD])) {
    delete normalized[LAST_MODIFIED_FIELD]
  }

  return normalized
}

module.exports = {
  isValidETag,
  isValidHttpDate,
  normalizeRequestHeaders,
  normalizeResponseHeaders
}
