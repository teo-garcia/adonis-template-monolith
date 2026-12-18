import { isIP } from 'node:net'

/**
 * Resolves the address used to key rate limits.
 *
 * With `trustProxyHops` at 0 only the socket peer counts and X-Forwarded-For is
 * ignored. With N, the Nth entry from the right is used (1 is the entry our own
 * proxy appended), so entries a client put in front of it cannot pick the key.
 * Falls back to the peer when the header is short or the entry is not an IP.
 */
export const resolveClientAddress = (
  peerAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustProxyHops: number
) => {
  const peer = peerAddress ?? 'unknown'

  if (trustProxyHops < 1 || forwardedFor === undefined) {
    return peer
  }

  const entries = [forwardedFor]
    .flat()
    .join(',')
    .split(',')
    .map((entry) => entry.trim())
  const entry = entries.at(-trustProxyHops)

  return entries.length >= trustProxyHops && entry && isIP(entry) ? entry : peer
}
