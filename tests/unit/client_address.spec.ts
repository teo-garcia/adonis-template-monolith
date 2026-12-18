import { test } from '@japa/runner'

import { resolveClientAddress } from '#services/client_address'

test.group('resolveClientAddress', () => {
  test('ignores X-Forwarded-For when no proxy is trusted', ({ assert }) => {
    assert.equal(
      resolveClientAddress('10.0.0.1', '198.51.100.7', 0),
      '10.0.0.1'
    )
  })

  test('uses the entry the trusted proxy appended', ({ assert }) => {
    assert.equal(
      resolveClientAddress('10.0.0.1', '192.0.2.9, 198.51.100.7', 1),
      '198.51.100.7'
    )
  })

  test('counts hops from the right', ({ assert }) => {
    assert.equal(
      resolveClientAddress('10.0.0.1', '192.0.2.9, 198.51.100.7, 10.0.0.2', 2),
      '198.51.100.7'
    )
  })

  test('falls back to the peer when the header is short or invalid', ({
    assert,
  }) => {
    assert.equal(resolveClientAddress('10.0.0.1', undefined, 1), '10.0.0.1')
    assert.equal(
      resolveClientAddress('10.0.0.1', '198.51.100.7', 2),
      '10.0.0.1'
    )
    assert.equal(resolveClientAddress('10.0.0.1', 'not-an-ip', 1), '10.0.0.1')
  })
})
