// Sends the cards, however long a connection is gone.
const RETRY = 4000

/** The site had no time for it, which is no answer to what was asked. */
const isBusy = ({ status }) => status === 429 || status >= 500
/** The request never got an answer, in the words of every browser. */
const isLost = error =>
  !error.status && (error.name === 'TimeoutError' || /fetch|network|load failed/i.test(error.message))

/**
 * `send` says itself when it is too late, with an error that is none of these.
 * Without a connection it goes on trying. The same cards count once, however often they arrive. `onSlow` is called when
 * it takes longer than it should.
 */
export async function persist(send, onSlow) {
  const slow = setTimeout(onSlow, RETRY)
  try {
    for (;;) {
      try {
        return await send()
      } catch (error) {
        if (!isLost(error) && !isBusy(error)) throw error
        onSlow()
        await new Promise(resolve => {
          addEventListener('online', resolve, { once: true })
          setTimeout(resolve, Math.max(RETRY, error.wait ?? 0))
        })
      }
    }
  } finally {
    clearTimeout(slow)
  }
}
