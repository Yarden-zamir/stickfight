// Sends the cards, however long a connection is gone.
const RETRY = 4000

/** The request never got an answer, in the words of every browser. */
const isLost = error =>
  !error.status && (error.name === 'TimeoutError' || /fetch|network|load failed/i.test(error.message))

/**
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
        if (!isLost(error)) throw error
        onSlow()
        await new Promise(resolve => {
          addEventListener('online', resolve, { once: true })
          setTimeout(resolve, RETRY)
        })
      }
    }
  } finally {
    clearTimeout(slow)
  }
}
