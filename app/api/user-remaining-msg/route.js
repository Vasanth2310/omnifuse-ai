import { currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import sql from "@/db";

const FREE_DAILY_LIMIT = 5;

export async function POST(req) {
  try {
    const user = await currentUser();
    const email = user?.primaryEmailAddress?.emailAddress;
    if (!email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const token = Number(body?.token ?? 0);

    // Ensure user exists and reset quota if the 24-hour window has expired
    const [account] = await sql`
      INSERT INTO users (email, name, remaining_msg, quota_reset_at)
      VALUES (${email}, ${user.fullName ?? null}, ${FREE_DAILY_LIMIT}, NOW() + INTERVAL '24 hours')
      ON CONFLICT (email) DO UPDATE SET
        remaining_msg = CASE
          WHEN users.quota_reset_at <= NOW() THEN ${FREE_DAILY_LIMIT}
          ELSE users.remaining_msg
        END,
        quota_reset_at = CASE
          WHEN users.quota_reset_at <= NOW() THEN NOW() + INTERVAL '24 hours'
          ELSE users.quota_reset_at
        END
      RETURNING remaining_msg, quota_reset_at
    `;

    if (token > 0) {
      const [deducted] = await sql`
        UPDATE users
        SET remaining_msg = remaining_msg - ${token}
        WHERE email = ${email} AND remaining_msg >= ${token}
        RETURNING remaining_msg, quota_reset_at
      `;

      if (!deducted) {
        return NextResponse.json({
          allowed: false,
          error: "Too many Requests",
          remainingToken: account.remaining_msg,
        });
      }

      return NextResponse.json({
        allowed: true,
        remainingToken: deducted.remaining_msg,
      });
    }

    return NextResponse.json({
      remainingToken: account.remaining_msg,
    });
  } catch (err) {
    console.error("POST /api/user-remaining-msg error:", err);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
