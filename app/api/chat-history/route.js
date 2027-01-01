import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import sql from '@/db'
import { flattenChatForRag, indexChunksForUser } from '@/lib/rag'

function mapChatRow(row) {
  return {
    chatId: row.chat_id,
    userEmail: row.user_email,
    messages: row.messages ?? {},
    lastUpdated: Number(row.last_updated),
  }
}

function getChatTitle(messages) {
  const all = Object.values(messages || {}).flat()
  const firstUser = all.find((m) => m?.role === 'user' && m?.content)
  return firstUser ? `Chat: ${firstUser.content.slice(0, 60)}` : 'Past Conversation'
}

export async function GET() {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const rows = await sql`
      SELECT chat_id, user_email, messages, last_updated
      FROM chat_history
      WHERE user_email = ${email}
      ORDER BY last_updated DESC
    `

    return NextResponse.json({ chats: rows.map(mapChatRow) })
  } catch (err) {
    console.error('GET /api/chat-history error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function POST(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { chatId, messages, lastUpdated } = await req.json()
    if (!chatId || !messages) {
      return NextResponse.json({ error: 'chatId and messages are required' }, { status: 400 })
    }

    const timestamp = Number(lastUpdated) || Date.now()

    await sql`
      INSERT INTO users (email, name)
      VALUES (${email}, ${user.fullName ?? null})
      ON CONFLICT (email) DO NOTHING
    `

    const [saved] = await sql`
      INSERT INTO chat_history (chat_id, user_email, messages, last_updated)
      VALUES (${chatId}, ${email}, ${sql.json(messages)}, ${timestamp})
      ON CONFLICT (chat_id) DO UPDATE
        SET messages = EXCLUDED.messages,
            last_updated = EXCLUDED.last_updated
        WHERE chat_history.user_email = ${email}
      RETURNING chat_id, user_email, messages, last_updated
    `

    if (!saved) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Index conversation turns into per-user RAG memory so future prompts can retrieve them
    const ragText = flattenChatForRag(messages)
    if (ragText) {
      await indexChunksForUser({
        userEmail: email,
        sourceType: 'chat',
        sourceId: chatId,
        sourceTitle: getChatTitle(messages),
        text: ragText,
      }).catch((err) => console.error('RAG chat index error:', err))
    }

    return NextResponse.json({ chat: mapChatRow(saved) })
  } catch (err) {
    console.error('POST /api/chat-history error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
