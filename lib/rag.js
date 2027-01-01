import sql from '@/db'

/**
 * Split text into overlapping chunks for accurate RAG retrieval.
 */
export function chunkText(text, chunkSize = 600, overlap = 100) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!clean) return []
  if (clean.length <= chunkSize) return [clean]

  const chunks = []
  let start = 0
  while (start < clean.length) {
    const end = Math.min(start + chunkSize, clean.length)
    chunks.push(clean.slice(start, end))
    if (end >= clean.length) break
    start += chunkSize - overlap
  }
  return chunks
}

/**
 * Replace indexed RAG chunks for a specific user-owned item.
 * Always strictly scoped to userEmail.
 */
export async function indexChunksForUser({
  userEmail,
  sourceType,
  sourceId,
  sourceTitle,
  text,
}) {
  if (!userEmail || !sourceType || !sourceId) return

  await sql`
    DELETE FROM memory_chunks
    WHERE user_email = ${userEmail}
      AND source_type = ${sourceType}
      AND source_id = ${String(sourceId)}
  `

  const chunks = chunkText(text)
  if (chunks.length === 0) return

  const title = String(sourceTitle ?? 'Untitled').slice(0, 200)
  for (const chunk of chunks.slice(0, 40)) {
    await sql`
      INSERT INTO memory_chunks (user_email, source_type, source_id, source_title, chunk_text)
      VALUES (${userEmail}, ${sourceType}, ${String(sourceId)}, ${title}, ${chunk})
    `
  }
}

/**
 * Remove indexed RAG chunks for a deleted user-owned item.
 */
export async function deleteChunksForUser({ userEmail, sourceType, sourceId }) {
  if (!userEmail || !sourceType || !sourceId) return
  await sql`
    DELETE FROM memory_chunks
    WHERE user_email = ${userEmail}
      AND source_type = ${sourceType}
      AND source_id = ${String(sourceId)}
  `
}

/**
 * Retrieve the most relevant memory, source, and conversation chunks for a SINGLE user.
 * Enforces strict user_email isolation — never crosses tenant boundaries.
 */
export async function retrieveUserContext({ userEmail, query, limit = 6 }) {
  if (!userEmail) return []
  const q = String(query ?? '').trim()
  if (!q) return []

  // Primary ranked full-text search (strictly scoped to user_email)
  // For 'source' chunks, only include sources that are currently active.
  let rows = await sql`
    SELECT
      mc.id,
      mc.source_type,
      mc.source_id,
      mc.source_title,
      mc.chunk_text,
      ts_rank_cd(mc.search_vector, websearch_to_tsquery('english', ${q})) AS rank
    FROM memory_chunks mc
    LEFT JOIN research_sources rs
      ON mc.source_type = 'source' AND rs.id::text = mc.source_id AND rs.user_email = ${userEmail}
    WHERE mc.user_email = ${userEmail}
      AND (mc.source_type <> 'source' OR rs.active = TRUE)
      AND mc.search_vector @@ websearch_to_tsquery('english', ${q})
    ORDER BY rank DESC, mc.created_at DESC
    LIMIT ${limit}
  `

  // Fallback keyword OR search if strict websearch returned nothing
  if (rows.length === 0) {
    const keywords = q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
      .slice(0, 8)

    if (keywords.length > 0) {
      const orQuery = keywords.join(' | ')
      rows = await sql`
        SELECT
          mc.id,
          mc.source_type,
          mc.source_id,
          mc.source_title,
          mc.chunk_text,
          ts_rank_cd(mc.search_vector, to_tsquery('english', ${orQuery})) AS rank
        FROM memory_chunks mc
        LEFT JOIN research_sources rs
          ON mc.source_type = 'source' AND rs.id::text = mc.source_id AND rs.user_email = ${userEmail}
        WHERE mc.user_email = ${userEmail}
          AND (mc.source_type <> 'source' OR rs.active = TRUE)
          AND mc.search_vector @@ to_tsquery('english', ${orQuery})
        ORDER BY rank DESC, mc.created_at DESC
        LIMIT ${limit}
      `
    }
  }

  return rows.map((r) => ({
    id: r.id,
    sourceType: r.source_type,
    sourceId: r.source_id,
    title: r.source_title,
    content: r.chunk_text,
    score: Number(Number(r.rank ?? 0).toFixed(3)),
  }))
}

/**
 * Convert a chat_history messages object into clean searchable text for RAG indexing.
 */
export function flattenChatForRag(messages) {
  const parts = []
  Object.entries(messages || {}).forEach(([modelKey, list]) => {
    if (!Array.isArray(list)) return
    list.forEach((m) => {
      if (!m || m.loading || m.isError || !m.content) return
      parts.push(`[${m.role === 'user' ? 'User' : modelKey}]: ${m.content}`)
    })
  })
  return parts.join('\n')
}
