// The part of the site that cheese.mjs needs, for tests: one collection in memory, with the refusals of the real one.
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'

export async function startSite() {
  const rows = []
  const files = new Map() // path -> JSON
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, `http://${request.headers.host}`)
    const answer = (status, body) =>
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    if (files.has(url.pathname)) return answer(200, files.get(url.pathname))
    if (url.pathname !== '/_kitshn/data/moves') return answer(404, { error: { message: 'no such path' } })
    if (request.method === 'GET') return answer(200, page(rows, url.searchParams))
    if (request.headers['x-kitshn-requested'] !== '1' || request.headers.origin !== url.origin)
      return answer(403, { error: { message: 'not from this site' } })
    let body = ''
    for await (const chunk of request) body += chunk
    const createdAt = Math.max(Date.now(), (rows.at(-1)?.createdAt ?? 0) + 1)
    const row = { id: randomUUID(), createdAt, data: JSON.parse(body) }
    rows.push(row)
    answer(201, row)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { origin: `http://127.0.0.1:${server.address().port}`, rows, files, close: () => server.close() }
}

function page(rows, query) {
  const where = Object.entries(JSON.parse(query.get('where') ?? '{}'))
  const found = rows.filter(({ data }) => where.every(([key, value]) => data[key] === value))
  if (query.get('dir') !== 'asc') found.reverse()
  const from = Number(query.get('cursor') ?? 0)
  const to = from + Number(query.get('limit') ?? 50)
  return { rows: found.slice(from, to), cursor: to < found.length ? String(to) : null }
}
