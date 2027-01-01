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
      SELECT id, title, file_type, content, active, created_at
      FROM research_sources
      WHERE user_email = ${email}
      ORDER BY created_at DESC
    `
    return NextResponse.json({ sources: rows })
  } catch (err) {
    console.error('GET /api/sources error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { title, fileType, content } = await req.json()
    const cleanTitle = String(title ?? '').trim()
    const cleanContent = String(content ?? '').trim()
    if (!cleanTitle) {
      return NextResponse.json({ error: 'title is required' }, { status: 400 })
    }

    await sql`
      INSERT INTO users (email, name)
      VALUES (${email}, ${user.fullName ?? null})
      ON CONFLICT (email) DO NOTHING
    `

    const [created] = await sql`
      INSERT INTO research_sources (user_email, title, file_type, content, active)
      VALUES (${email}, ${cleanTitle.slice(0, 200)}, ${String(fileType ?? 'note').slice(0, 40)}, ${cleanContent.slice(0, 50000)}, TRUE)
      RETURNING id, title, file_type, content, active, created_at
    `

    // Index into per-user RAG chunk store
    await indexChunksForUser({
      userEmail: email,
      sourceType: 'source',
      sourceId: created.id,
      sourceTitle: created.title,
      text: created.content,
    }).catch((err) => console.error('RAG source index error:', err))

    return NextResponse.json({ source: created })
  } catch (err) {
    console.error('POST /api/sources error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function PATCH(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id, active } = await req.json()
    if (!id || typeof active !== 'boolean') {
      return NextResponse.json({ error: 'id and boolean active are required' }, { status: 400 })
    }

    const [updated] = await sql`
      UPDATE research_sources
      SET active = ${active}
      WHERE id = ${id} AND user_email = ${email}
      RETURNING id, title, file_type, content, active, created_at
    `
    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ source: updated })
  } catch (err) {
    console.error('PATCH /api/sources error:', err)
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
      DELETE FROM research_sources
      WHERE id = ${id} AND user_email = ${email}
      RETURNING id
    `
    if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    await deleteChunksForUser({
      userEmail: email,
      sourceType: 'source',
      sourceId: deleted.id,
    }).catch(() => {})

    return NextResponse.json({ ok: true, id: deleted.id })
  } catch (err) {
    console.error('DELETE /api/sources error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
