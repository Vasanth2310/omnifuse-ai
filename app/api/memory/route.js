import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import sql from '@/db'
import { deleteChunksForUser, indexChunksForUser } from '@/lib/rag'

export async function GET() {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const rows = await sql`
      SELECT id, content, category, created_at
      FROM user_memory
      WHERE user_email = ${email}
      ORDER BY created_at DESC
    `
    return NextResponse.json({ memories: rows })
  } catch (err) {
    console.error('GET /api/memory error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { content, category } = await req.json()
    const trimmed = String(content ?? '').trim()
    if (!trimmed) {
      return NextResponse.json({ error: 'Memory content is required' }, { status: 400 })
    }

    const cat = String(category ?? 'general').slice(0, 50)

    await sql`
      INSERT INTO users (email, name)
      VALUES (${email}, ${user.fullName ?? null})
      ON CONFLICT (email) DO NOTHING
    `

    const [created] = await sql`
      INSERT INTO user_memory (user_email, content, category)
      VALUES (${email}, ${trimmed.slice(0, 2000)}, ${cat})
      RETURNING id, content, category, created_at
    `

    // Index into per-user RAG chunk store
    await indexChunksForUser({
      userEmail: email,
      sourceType: 'memory',
      sourceId: created.id,
      sourceTitle: `Memory (${cat})`,
      text: created.content,
    }).catch((err) => console.error('RAG memory index error:', err))

    return NextResponse.json({ memory: created })
  } catch (err) {
    console.error('POST /api/memory error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function DELETE(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })

    const [deleted] = await sql`
      DELETE FROM user_memory
      WHERE id = ${id} AND user_email = ${email}
      RETURNING id
    `
    if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    await deleteChunksForUser({
      userEmail: email,
      sourceType: 'memory',
      sourceId: deleted.id,
    }).catch(() => {})

    return NextResponse.json({ ok: true, id: deleted.id })
  } catch (err) {
    console.error('DELETE /api/memory error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
