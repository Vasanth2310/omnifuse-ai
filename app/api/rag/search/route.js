import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import { retrieveUserContext } from '@/lib/rag'

export async function GET(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const q = searchParams.get('q') ?? ''
    if (!q.trim()) {
      return NextResponse.json({ results: [] })
    }

    const results = await retrieveUserContext({
      userEmail: email,
      query: q,
      limit: 10,
    })

    return NextResponse.json({ results })
  } catch (err) {
    console.error('GET /api/rag/search error:', err)
    return NextResponse.json({ error: 'Search error' }, { status: 500 })
  }
}
