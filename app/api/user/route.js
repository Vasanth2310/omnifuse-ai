import { NextResponse } from 'next/server'
import { currentUser } from '@clerk/nextjs/server'
import sql from '@/db'

function mapUserRow(row) {
  return {
    email: row.email,
    name: row.name,
    plan: row.plan,
    credits: row.credits,
    remainingMsg: row.remaining_msg,
    selectedModelPref: row.selected_model_pref ?? null,
    createdAt: row.created_at,
  }
}

export async function POST() {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [existing] = await sql`
      SELECT email, name, plan, credits, remaining_msg, selected_model_pref, created_at
      FROM users
      WHERE email = ${email}
    `

    if (existing) {
      return NextResponse.json({ user: mapUserRow(existing), isNew: false })
    }

    const [created] = await sql`
      INSERT INTO users (email, name, plan, credits, remaining_msg)
      VALUES (${email}, ${user.fullName ?? null}, 'Free', 1000, 5)
      ON CONFLICT (email) DO UPDATE SET name = COALESCE(users.name, EXCLUDED.name)
      RETURNING email, name, plan, credits, remaining_msg, selected_model_pref, created_at
    `

    return NextResponse.json({ user: mapUserRow(created), isNew: true })
  } catch (err) {
    console.error('POST /api/user error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}

export async function PATCH(req) {
  try {
    const user = await currentUser()
    const email = user?.primaryEmailAddress?.emailAddress
    if (!email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    if (!Object.prototype.hasOwnProperty.call(body, 'selectedModelPref')) {
      return NextResponse.json({ error: 'selectedModelPref is required' }, { status: 400 })
    }

    const [updated] = await sql`
      UPDATE users
      SET selected_model_pref = ${sql.json(body.selectedModelPref ?? null)}
      WHERE email = ${email}
      RETURNING email, name, plan, credits, remaining_msg, selected_model_pref, created_at
    `

    if (!updated) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    return NextResponse.json({ user: mapUserRow(updated) })
  } catch (err) {
    console.error('PATCH /api/user error:', err)
    return NextResponse.json({ error: 'Database error' }, { status: 500 })
  }
}
