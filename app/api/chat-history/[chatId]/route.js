import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import sql from '@/db'
import { deleteChunksForUser } from '@/lib/rag'

export async function GET(_req, context) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { chatId } = await context.params
    const [row] = await sql`
      SELECT chat_id, user_email, messages, last_updated
      FROM chat_history
      WHERE chat_id = ${chatId} AND user_email = ${email}
    `

    if (!row) {
      return NextResponse.json({ error: 'Chat not found' }, { status: 404 })
    }

    return NextResponse.json({
      chat: {
        chatId: row.chat_id,
        userEmail: row.user_email,
        messages: row.messages ?? {},
        lastUpdated: Number(row.last_updated),
      },
    })
  } catch (err) {
    console.error('GET /api/chat-history/[chatId] error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function DELETE(_req, context) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { chatId } = await context.params
    const [deleted] = await sql`
      DELETE FROM chat_history
      WHERE chat_id = ${chatId} AND user_email = ${email}
      RETURNING chat_id
    `

    if (!deleted) {
      return NextResponse.json({ error: 'Chat not found' }, { status: 404 })
    }

    await deleteChunksForUser({
      userEmail: email,
      sourceType: 'chat',
      sourceId: deleted.chat_id,
    }).catch(() => {})

    return NextResponse.json({ ok: true, chatId: deleted.chat_id })
  } catch (err) {
    console.error('DELETE /api/chat-history/[chatId] error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
