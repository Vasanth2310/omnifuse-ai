import React from 'react'
import { Progress } from "@/components/ui/progress"

const DAILY_LIMIT = 5;

function UsageCreditProgress({ remainingToken }) {
  const safeRemaining =
    typeof remainingToken === 'number' && !Number.isNaN(remainingToken)
      ? Math.max(0, Math.min(DAILY_LIMIT, remainingToken))
      : DAILY_LIMIT;
  const used = DAILY_LIMIT - safeRemaining;

  return (
    <div className='p-3 border rounded-2xl mb-5 flex flex-col gap-2'>
      <h2 className='font-bold text-xl'>Free Plan</h2>
      <p className='text-gray-400'>{used}/{DAILY_LIMIT} messages used</p>
      <Progress value={(used / DAILY_LIMIT) * 100} />
    </div>
  )
}

export default UsageCreditProgress
