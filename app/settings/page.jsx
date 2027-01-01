"use client"
import React, { useContext, useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useAuth, useClerk, useUser, SignInButton } from '@clerk/nextjs'
import { useTheme } from 'next-themes'
import { ArrowLeft, Check, CheckCircle2, LogOut, Monitor, Moon, Sun, User2, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import UsageCreditProgress from '@/app/_components/UsageCreditProgress'
import PricingModel from '@/app/_components/PricingModel'
import AiModelList from '@/shared/AiModelList'
import { AiSelectedModelContext } from '@/context/AiSelectedModelContext'
import axios from 'axios'
import { toast } from 'sonner'

export default function SettingsPage() {
  const { user, isLoaded } = useUser()
  const { has } = useAuth()
  const clerk = useClerk()
  const { theme, setTheme } = useTheme()
  const { aiSelectedModels, setAiSelectedModels } = useContext(AiSelectedModelContext)

  const [remainingToken, setRemainingToken] = useState(5)
  const [saving, setSaving] = useState(false)
  const [upgrading, setUpgrading] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const isUnlimited = typeof has === 'function'
    ? has({ plan: 'unlimited_plan' })
    : user?.publicMetadata?.plan === 'unlimited_plan'

  useEffect(() => {
    if (!user) return
    axios.post('/api/user-remaining-msg', { token: 0 })
      .then((res) => {
        if (typeof res?.data?.remainingToken === 'number') {
          setRemainingToken(res.data.remainingToken)
        }
      })
      .catch(() => {})
  }, [user])

  const visibleModels = AiModelList.filter((m) => !m.premium || isUnlimited)

  const toggleModel = (modelKey, checked) => {
    const modelDef = AiModelList.find((m) => m.model === modelKey)
    const fallbackId = modelDef?.subModel?.find((s) => !s.premium || isUnlimited)?.id ?? ''
    setAiSelectedModels((prev) => ({
      ...prev,
      [modelKey]: {
        ...(prev?.[modelKey] ?? {}),
        enable: checked,
        modelId: prev?.[modelKey]?.modelId ?? fallbackId,
      },
    }))
  }

  const changeSubModel = (modelKey, modelId) => {
    setAiSelectedModels((prev) => ({
      ...prev,
      [modelKey]: {
        ...(prev?.[modelKey] ?? {}),
        modelId,
      },
    }))
  }

  const handleSavePrefs = async () => {
    if (!user) return
    setSaving(true)
    try {
      const res = await fetch('/api/user', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedModelPref: aiSelectedModels }),
      })
      if (!res.ok) throw new Error('Save failed')
      toast.success('Model preferences saved')
    } catch {
      toast.error('Failed to save preferences')
    } finally {
      setSaving(false)
    }
  }

  const handleDevUpgrade = async () => {
    setUpgrading(true)
    try {
      const res = await fetch('/api/upgrade-plan', { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.info(data?.error ?? 'Please complete checkout via the Pricing modal.')
        return
      }
      toast.success('Upgraded! Refreshing to unlock premium models...')
      window.location.reload()
    } catch {
      toast.error('Upgrade failed')
    } finally {
      setUpgrading(false)
    }
  }

  const primaryEmail =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress ??
    ''

  return (
    <div className='max-w-4xl mx-auto px-6 py-8 space-y-6'>
      {/* Header */}
      <div>
        <Link
          href='/'
          className='inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-2 transition-colors'
        >
          <ArrowLeft className='h-4 w-4' />
          Back to Chat
        </Link>
        <h1 className='text-2xl font-bold tracking-tight'>Settings</h1>
        <p className='text-sm text-muted-foreground'>
          Manage your profile, theme, default AI models, and plan upgrade options.
        </p>
      </div>

      {/* Plan Upgrade Section */}
      <section className='border rounded-2xl p-6 bg-card shadow-xs space-y-4'>
        <div>
          <h2 className='text-lg font-semibold'>Plan &amp; Upgrade</h2>
          <p className='text-sm text-muted-foreground'>
            Upgrade to unlock premium models (GPT 4.1, Gemini 2.5 Pro, Llama 3.3 70B) and unlimited research prompts.
          </p>
        </div>

        <div className='grid sm:grid-cols-2 gap-4'>
          {/* Free Plan */}
          <div className={`border rounded-xl p-5 flex flex-col justify-between gap-4 ${!isUnlimited ? 'border-primary/60 bg-primary/5' : ''}`}>
            <div className='space-y-2'>
              <div className='flex items-center justify-between'>
                <h3 className='font-semibold'>Free Plan</h3>
                {!isUnlimited && (
                  <span className='text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary'>
                    Current
                  </span>
                )}
              </div>
              <p className='text-2xl font-bold'>$0<span className='text-xs font-normal text-muted-foreground'> / month</span></p>
              <ul className='text-xs text-muted-foreground space-y-1.5 pt-2'>
                <li className='flex items-center gap-2'><CheckCircle2 className='h-3.5 w-3.5 text-green-600' /> 5 multi-model prompts per 24h</li>
                <li className='flex items-center gap-2'><CheckCircle2 className='h-3.5 w-3.5 text-green-600' /> Free models (GPT Mini/Nano, Gemma, DeepSeek)</li>
                <li className='flex items-center gap-2'><CheckCircle2 className='h-3.5 w-3.5 text-green-600' /> Private Research Notebook &amp; Memory</li>
              </ul>
            </div>
            {user && !isUnlimited && (
              <UsageCreditProgress remainingToken={remainingToken} />
            )}
          </div>

          {/* Pro / Research Unlimited Plan */}
          <div className={`border rounded-xl p-5 flex flex-col justify-between gap-4 ${isUnlimited ? 'border-purple-500 bg-purple-50/40 dark:bg-purple-950/20' : ''}`}>
            <div className='space-y-2'>
              <div className='flex items-center justify-between'>
                <h3 className='font-semibold flex items-center gap-1.5'>
                  <Zap className='h-4 w-4 text-purple-600' />
                  Research Unlimited
                </h3>
                {isUnlimited && (
                  <span className='text-[11px] font-medium px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-200'>
                    Active
                  </span>
                )}
              </div>
              <p className='text-2xl font-bold'>Pro<span className='text-xs font-normal text-muted-foreground'> / Clerk Billing</span></p>
              <ul className='text-xs text-muted-foreground space-y-1.5 pt-2'>
                <li className='flex items-center gap-2'><CheckCircle2 className='h-3.5 w-3.5 text-purple-600' /> Unlimited daily research prompts</li>
                <li className='flex items-center gap-2'><CheckCircle2 className='h-3.5 w-3.5 text-purple-600' /> Unlock GPT 4.1, Gemini 2.5 Pro &amp; Llama 3.3 70B</li>
                <li className='flex items-center gap-2'><CheckCircle2 className='h-3.5 w-3.5 text-purple-600' /> Full multimodal &amp; Fuse Synthesis workflows</li>
              </ul>
            </div>
            {!isUnlimited && (
              <div className='space-y-2'>
                <PricingModel>
                  <Button className='w-full bg-purple-600 hover:bg-purple-700 text-white'>
                    <Zap className='h-4 w-4 mr-1.5' />
                    View Pricing &amp; Upgrade
                  </Button>
                </PricingModel>
                {user && (
                  <Button variant='outline' size='sm' className='w-full text-xs' onClick={handleDevUpgrade} disabled={upgrading}>
                    {upgrading ? 'Upgrading...' : 'Activate Plan (Dev Only)'}
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Profile Card */}
      <section className='border rounded-2xl p-6 bg-card shadow-xs space-y-4'>
        <div className='flex items-center gap-2'>
          <User2 className='h-5 w-5 text-muted-foreground' />
          <h2 className='text-lg font-semibold'>Profile</h2>
        </div>

        {!isLoaded ? (
          <p className='text-sm text-muted-foreground'>Loading profile...</p>
        ) : !user ? (
          <div className='flex items-center justify-between gap-4'>
            <p className='text-sm text-muted-foreground'>
              Sign in to sync your preferences, memory, and chat history.
            </p>
            <SignInButton mode='modal'>
              <Button>Sign In</Button>
            </SignInButton>
          </div>
        ) : (
          <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-4'>
            <div className='flex items-center gap-4'>
              {user.imageUrl ? (
                <img
                  src={user.imageUrl}
                  alt={user.fullName ?? 'Profile'}
                  className='h-12 w-12 rounded-full object-cover border'
                />
              ) : (
                <div className='h-12 w-12 rounded-full bg-muted flex items-center justify-center'>
                  <User2 className='h-6 w-6 text-muted-foreground' />
                </div>
              )}
              <div>
                <p className='font-semibold'>{user.fullName ?? 'OmniFuse User'}</p>
                <p className='text-sm text-muted-foreground'>{primaryEmail}</p>
              </div>
            </div>
            <Button variant='outline' size='sm' onClick={() => clerk.signOut({ redirectUrl: '/' })}>
              <LogOut className='h-4 w-4 mr-1.5' />
              Sign out
            </Button>
          </div>
        )}
      </section>

      {/* Appearance Card */}
      <section className='border rounded-2xl p-6 bg-card shadow-xs space-y-4'>
        <div>
          <h2 className='text-lg font-semibold'>Appearance</h2>
          <p className='text-sm text-muted-foreground'>Choose how OmniFuse AI looks on your device.</p>
        </div>

        <div className='grid grid-cols-3 gap-3 max-w-md'>
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'System', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => {
            const active = mounted && theme === id
            return (
              <button
                key={id}
                type='button'
                onClick={() => setTheme(id)}
                className={`flex flex-col items-center gap-2 p-3 rounded-xl border text-sm font-medium transition-all ${
                  active
                    ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                    : 'hover:bg-muted/60 text-muted-foreground'
                }`}
              >
                <Icon className='h-5 w-5' />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Default AI Models Card */}
      <section className='border rounded-2xl p-6 bg-card shadow-xs space-y-4'>
        <div className='flex items-start justify-between gap-4'>
          <div>
            <h2 className='text-lg font-semibold'>Default AI Models</h2>
            <p className='text-sm text-muted-foreground'>
              {isUnlimited
                ? 'Choose which models appear by default and their active version.'
                : 'Free models available on your plan. Upgrade above to unlock premium models.'}
            </p>
          </div>
          {user && (
            <Button size='sm' onClick={handleSavePrefs} disabled={saving}>
              <Check className='h-4 w-4 mr-1.5' />
              {saving ? 'Saving...' : 'Save Preferences'}
            </Button>
          )}
        </div>

        <div className='divide-y border rounded-xl'>
          {visibleModels.map((model) => {
            const isEnabled = Boolean(aiSelectedModels?.[model.model]?.enable)
            const selectedModelId = aiSelectedModels?.[model.model]?.modelId ?? ''
            const freeSubs = model.subModel.filter((s) => !s.premium)
            const premiumSubs = model.subModel.filter((s) => s.premium)

            return (
              <div key={model.model} className='flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4'>
                <div className='flex items-center gap-3'>
                  <Image src={model.icon} alt={model.model} width={28} height={28} className='rounded-md' />
                  <div>
                    <p className='font-medium text-sm'>{model.model}</p>
                    <p className='text-xs text-muted-foreground'>
                      {freeSubs.length} free{isUnlimited && premiumSubs.length > 0 ? ` · ${premiumSubs.length} premium` : ''}
                    </p>
                  </div>
                </div>

                <div className='flex items-center gap-3'>
                  <Select
                    value={selectedModelId}
                    onValueChange={(value) => changeSubModel(model.model, value)}
                    disabled={!isEnabled}
                  >
                    <SelectTrigger className='w-[220px]'>
                      <SelectValue placeholder='Select model' />
                    </SelectTrigger>
                    <SelectContent>
                      {freeSubs.length > 0 && (
                        <SelectGroup className='px-2'>
                          <SelectLabel>Free</SelectLabel>
                          {freeSubs.map((sub) => (
                            <SelectItem key={sub.id} value={sub.id}>
                              {sub.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                      {isUnlimited && premiumSubs.length > 0 && (
                        <SelectGroup className='px-2'>
                          <SelectLabel>Premium</SelectLabel>
                          {premiumSubs.map((sub) => (
                            <SelectItem key={sub.id} value={sub.id}>
                              {sub.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>

                  <Switch
                    checked={isEnabled}
                    onCheckedChange={(checked) => toggleModel(model.model, checked)}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
