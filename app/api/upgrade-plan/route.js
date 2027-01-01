import { NextResponse } from 'next/server';
import { currentUser, clerkClient } from '@clerk/nextjs/server';
import sql from '@/db';

export async function POST() {
  try {
    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress;
    if (!user || !email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // In production, plan upgrades must come from a verified billing webhook (Clerk Billing / Stripe)
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { error: 'Please complete checkout via the Pricing modal to upgrade.' },
        { status: 403 }
      );
    }

    const client = await clerkClient();
    await client.users.updateUser(user.id, {
      publicMetadata: { ...(user.publicMetadata || {}), plan: 'unlimited_plan' },
    });

    await sql`
      UPDATE users
      SET plan = 'unlimited_plan'
      WHERE email = ${email}
    `;

    return NextResponse.json({ ok: true, plan: 'unlimited_plan' });
  } catch (err) {
    console.error('Upgrade API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
