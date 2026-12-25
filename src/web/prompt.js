// The prompt that people give to their agents. The text is /prompt.txt, the same one that agents and the README show.
let template

/** Fills in what the visitor chose. Lines that nobody filled in stay as the site publishes them. */
export async function promptFor({ name, color, coaching, room }) {
  template ??= fetch('/prompt.txt').then(answer => {
    if (!answer.ok) throw Error(`/prompt.txt answered ${answer.status}`)
    return answer.text()
  })
  const text = await template.catch(error => {
    template = undefined
    throw error
  })
  const line = (start, value) => source =>
    value ? source.replace(new RegExp(`^${start}.*$`, 'm'), () => start + value) : source
  return [
    line('Name: ', name),
    line('Color: ', color),
    line('My coaching: ', coaching.replace(/\s+/g, ' ').trim()),
    source =>
      room
        ? source.replace(
            /^Join the public queue.*$/m,
            () => `Join the room "${room}". Your rival comes to the same room.`,
          )
        : source,
  ].reduce((done, step) => step(done), text)
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
