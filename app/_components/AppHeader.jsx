"use client"
import React, { useContext } from 'react'
import { usePathname } from 'next/navigation'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { BookOpen, User2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AiSelectedModelContext } from '@/context/AiSelectedModelContext'
import AiModelList from '@/shared/AiModelList'
import { SignInButton, UserButton, useAuth, useUser } from '@clerk/nextjs'

function AppHeader() {
  const pathname = usePathname()
  const {
    aiSelectedModels,
    setNotebookOpen,
    activeSourcesCount,
    memoriesCount,
  } = useContext(AiSelectedModelContext)
  const { user } = useUser()
  const { has } = useAuth()

  const isUnlimited = typeof has === 'function'
    ? has({ plan: 'unlimited_plan' })
    : user?.publicMetadata?.plan === 'unlimited_plan'

  const activeCount = AiModelList.filter(
    (m) => (!m.premium || isUnlimited) && aiSelectedModels?.[m.model]?.enable
  ).length

  const contextCount = activeSourcesCount + memoriesCount

  return (
    <header className='h-14 px-3 w-full border-b bg-background/95 backdrop-blur sticky top-0 z-20 flex justify-between items-center gap-2'>
      {/* Top-left: Profile button + Sidebar minimize trigger + Title */}
      <div className='flex items-center gap-2.5 min-w-0'>
        {user ? (
          <div className='flex items-center'>
            <UserButton
              appearance={{
                elements: {
                  avatarBox: 'h-8 w-8',
                },
              }}
            />
          </div>
        ) : (
          <SignInButton mode='modal'>
            <Button variant='outline' size='sm' className='h-8 gap-1.5 text-xs'>
              <User2 className='h-3.5 w-3.5' />
              Sign In
            </Button>
          </SignInButton>
        )}

        <div className='h-4 w-px bg-border' />

        <SidebarTrigger title='Minimize / expand sidebar' />

        <span className='font-semibold text-sm tracking-tight truncate'>
          {pathname === '/settings' ? 'Settings' : 'OmniFuse AI'}
        </span>

        {pathname !== '/settings' && (
          <span className='hidden sm:inline-flex text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0'>
            {activeCount} {activeCount === 1 ? 'model' : 'models'}
          </span>
        )}
      </div>

      {/* Top-right: NotebookLM Research Panel trigger */}
      <div className='flex items-center gap-2 shrink-0'>
        <Button
          variant='outline'
          size='sm'
          className='h-8 text-xs gap-1.5'
          onClick={() => setNotebookOpen(true)}
        >
          <BookOpen className='h-3.5 w-3.5' />
          <span>Notebook</span>
          {contextCount > 0 && (
            <span className='ml-0.5 px-1.5 py-0.2 rounded-full bg-primary/10 text-primary text-[10px] font-semibold'>
              {contextCount}
            </span>
          )}
        </Button>
      </div>
    </header>
  )
}

export default AppHeader
