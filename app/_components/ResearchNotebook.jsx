"use client"
import React, { useContext, useEffect, useRef, useState } from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { BookOpen, Brain, FileText, Plus, Search, Trash2, Upload } from 'lucide-react'
import { AiSelectedModelContext } from '@/context/AiSelectedModelContext'
import { useUser } from '@clerk/nextjs'
import axios from 'axios'
import { toast } from 'sonner'

export default function ResearchNotebook() {
  const { user } = useUser()
  const {
    notebookOpen,
    setNotebookOpen,
    setActiveSourcesCount,
    setMemoriesCount,
  } = useContext(AiSelectedModelContext)

  const [tab, setTab] = useState('sources')
  const [sources, setSources] = useState([])
  const [memories, setMemories] = useState([])

  // Add source form
  const [sourceTitle, setSourceTitle] = useState('')
  const [sourceContent, setSourceContent] = useState('')
  const [savingSource, setSavingSource] = useState(false)
  const fileInputRef = useRef(null)

  // Add memory form
  const [memoryContent, setMemoryContent] = useState('')
  const [memoryCategory, setMemoryCategory] = useState('research')
  const [savingMemory, setSavingMemory] = useState(false)

  // RAG search
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (user) {
      fetchSources()
      fetchMemories()
    }
  }, [user])

  useEffect(() => {
    setActiveSourcesCount(sources.filter((s) => s.active).length)
  }, [sources, setActiveSourcesCount])

  useEffect(() => {
    setMemoriesCount(memories.length)
  }, [memories, setMemoriesCount])

  const fetchSources = async () => {
    try {
      const res = await axios.get('/api/sources')
      setSources(res?.data?.sources ?? [])
    } catch {
      // silent if unauth
    }
  }

  const fetchMemories = async () => {
    try {
      const res = await axios.get('/api/memory')
      setMemories(res?.data?.memories ?? [])
    } catch {
      // silent if unauth
    }
  }

  const handleAddSource = async () => {
    if (!sourceTitle.trim() || !sourceContent.trim()) {
      toast.error('Title and content are required')
      return
    }
    setSavingSource(true)
    try {
      const res = await axios.post('/api/sources', {
        title: sourceTitle.trim(),
        fileType: 'note',
        content: sourceContent.trim(),
      })
      if (res?.data?.source) {
        setSources((prev) => [res.data.source, ...prev])
        setSourceTitle('')
        setSourceContent('')
        toast.success('Source added to your private notebook')
      }
    } catch {
      toast.error('Failed to add source')
    } finally {
      setSavingSource(false)
    }
  }

  const handleUploadSourceFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    const isText =
      file.type.startsWith('text/') ||
      /\.(txt|md|csv|json|log|py|js|ts|jsx|tsx)$/i.test(file.name)

    try {
      let text = ''
      if (isText) {
        text = await file.text()
      } else {
        text = `Uploaded file: ${file.name} (${file.type || 'document'}, ${(file.size / 1024).toFixed(1)} KB). Note: binary preview metadata saved.`
      }

      const res = await axios.post('/api/sources', {
        title: file.name,
        fileType: file.type || 'document',
        content: text.slice(0, 50000),
      })
      if (res?.data?.source) {
        setSources((prev) => [res.data.source, ...prev])
        toast.success(`Added "${file.name}" to Sources`)
      }
    } catch {
      toast.error('Failed to upload source')
    }
  }

  const toggleSourceActive = async (id, active) => {
    try {
      await axios.patch('/api/sources', { id, active })
      setSources((prev) => prev.map((s) => (s.id === id ? { ...s, active } : s)))
    } catch {
      toast.error('Failed to update source')
    }
  }

  const deleteSource = async (id) => {
    try {
      await axios.delete(`/api/sources?id=${encodeURIComponent(id)}`)
      setSources((prev) => prev.filter((s) => s.id !== id))
      toast.success('Source deleted')
    } catch {
      toast.error('Failed to delete source')
    }
  }

  const handleAddMemory = async () => {
    if (!memoryContent.trim()) return
    setSavingMemory(true)
    try {
      const res = await axios.post('/api/memory', {
        content: memoryContent.trim(),
        category: memoryCategory,
      })
      if (res?.data?.memory) {
        setMemories((prev) => [res.data.memory, ...prev])
        setMemoryContent('')
        toast.success('Saved to your private memory')
      }
    } catch {
      toast.error('Failed to save memory')
    } finally {
      setSavingMemory(false)
    }
  }

  const deleteMemory = async (id) => {
    try {
      await axios.delete(`/api/memory?id=${encodeURIComponent(id)}`)
      setMemories((prev) => prev.filter((m) => m.id !== id))
      toast.success('Memory removed')
    } catch {
      toast.error('Failed to delete memory')
    }
  }

  const handleSearch = async () => {
    if (!searchQuery.trim()) return
    setSearching(true)
    try {
      const res = await axios.get(`/api/rag/search?q=${encodeURIComponent(searchQuery.trim())}`)
      setSearchResults(res?.data?.results ?? [])
    } catch {
      toast.error('Search failed')
    } finally {
      setSearching(false)
    }
  }

  return (
    <Sheet open={notebookOpen} onOpenChange={setNotebookOpen}>
      <SheetContent className='w-full sm:max-w-md flex flex-col p-0'>
        <SheetHeader className='px-5 pt-5 pb-3 border-b'>
          <SheetTitle className='flex items-center gap-2 text-base'>
            <BookOpen className='h-4 w-4 text-primary' />
            Research Notebook
          </SheetTitle>
          <SheetDescription className='text-xs'>
            Private to your account only. Active sources and memory are automatically grounded into every model response.
          </SheetDescription>

          <div className='flex gap-1.5 pt-2'>
            <Button
              size='sm'
              variant={tab === 'sources' ? 'default' : 'outline'}
              className='flex-1 text-[11px] h-8 px-2'
              onClick={() => setTab('sources')}
            >
              <FileText className='h-3.5 w-3.5 mr-1' />
              Sources ({sources.filter((s) => s.active).length})
            </Button>
            <Button
              size='sm'
              variant={tab === 'memory' ? 'default' : 'outline'}
              className='flex-1 text-[11px] h-8 px-2'
              onClick={() => setTab('memory')}
            >
              <Brain className='h-3.5 w-3.5 mr-1' />
              Memory ({memories.length})
            </Button>
            <Button
              size='sm'
              variant={tab === 'search' ? 'default' : 'outline'}
              className='flex-1 text-[11px] h-8 px-2'
              onClick={() => setTab('search')}
            >
              <Search className='h-3.5 w-3.5 mr-1' />
              RAG Search
            </Button>
          </div>
        </SheetHeader>

        <div className='flex-1 overflow-y-auto p-5 space-y-4'>
          {!user ? (
            <p className='text-sm text-muted-foreground text-center py-8'>
              Sign in to save private research sources and memory.
            </p>
          ) : tab === 'sources' ? (
            <>
              {/* Upload / Add Note */}
              <div className='space-y-2.5 p-3.5 rounded-xl border bg-muted/30'>
                <div className='flex items-center justify-between'>
                  <span className='text-xs font-semibold'>Add Research Source</span>
                  <button
                    type='button'
                    onClick={() => fileInputRef.current?.click()}
                    className='inline-flex items-center gap-1 text-xs text-primary hover:underline'
                  >
                    <Upload className='h-3.5 w-3.5' />
                    Upload file
                  </button>
                  <input
                    ref={fileInputRef}
                    type='file'
                    accept='.txt,.md,.csv,.json,.pdf,.doc,.docx,image/*,video/*'
                    className='hidden'
                    onChange={handleUploadSourceFile}
                  />
                </div>
                <Input
                  placeholder='Source title (e.g. Paper Notes, Dataset)'
                  value={sourceTitle}
                  onChange={(e) => setSourceTitle(e.target.value)}
                  className='h-8 text-xs bg-background'
                />
                <textarea
                  placeholder='Paste text, excerpt, findings, or notes to ground your AI models...'
                  value={sourceContent}
                  onChange={(e) => setSourceContent(e.target.value)}
                  rows={3}
                  className='w-full rounded-md border bg-background px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-primary resize-none'
                />
                <Button size='sm' className='w-full h-8 text-xs' onClick={handleAddSource} disabled={savingSource}>
                  <Plus className='h-3.5 w-3.5 mr-1' />
                  {savingSource ? 'Adding...' : 'Add Source'}
                </Button>
              </div>

              {/* Sources list */}
              <div className='space-y-2'>
                {sources.length === 0 ? (
                  <p className='text-xs text-muted-foreground text-center py-4'>
                    No research sources yet. Add notes or upload a file above.
                  </p>
                ) : (
                  sources.map((src) => (
                    <div key={src.id} className='p-3 rounded-xl border bg-background space-y-1.5'>
                      <div className='flex items-start justify-between gap-2'>
                        <div className='min-w-0 flex-1'>
                          <p className='text-xs font-medium truncate'>{src.title}</p>
                          <p className='text-[11px] text-muted-foreground line-clamp-2 mt-0.5'>
                            {src.content}
                          </p>
                        </div>
                        <div className='flex items-center gap-1.5 shrink-0'>
                          <Switch
                            checked={Boolean(src.active)}
                            onCheckedChange={(checked) => toggleSourceActive(src.id, checked)}
                            title='Include in model context'
                          />
                          <button
                            type='button'
                            onClick={() => deleteSource(src.id)}
                            className='text-muted-foreground hover:text-destructive p-1'
                            title='Delete source'
                          >
                            <Trash2 className='h-3.5 w-3.5' />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : tab === 'memory' ? (
            <>
              {/* Add Memory */}
              <div className='space-y-2.5 p-3.5 rounded-xl border bg-muted/30'>
                <span className='text-xs font-semibold block'>Add Private Memory</span>
                <p className='text-[11px] text-muted-foreground'>
                  Facts or preferences only your models can see (never shared with other users).
                </p>
                <div className='flex gap-2'>
                  {['research', 'preference', 'goal'].map((cat) => (
                    <button
                      key={cat}
                      type='button'
                      onClick={() => setMemoryCategory(cat)}
                      className={`text-[11px] px-2.5 py-1 rounded-full border capitalize transition-colors ${
                        memoryCategory === cat
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <textarea
                  placeholder='e.g. "I am researching CRISPR gene editing; prefer academic tone with citations."'
                  value={memoryContent}
                  onChange={(e) => setMemoryContent(e.target.value)}
                  rows={3}
                  className='w-full rounded-md border bg-background px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-primary resize-none'
                />
                <Button size='sm' className='w-full h-8 text-xs' onClick={handleAddMemory} disabled={savingMemory}>
                  <Plus className='h-3.5 w-3.5 mr-1' />
                  {savingMemory ? 'Saving...' : 'Save to Memory'}
                </Button>
              </div>

              {/* Memory list */}
              <div className='space-y-2'>
                {memories.length === 0 ? (
                  <p className='text-xs text-muted-foreground text-center py-4'>
                    No saved memory items yet.
                  </p>
                ) : (
                  memories.map((mem) => (
                    <div key={mem.id} className='p-3 rounded-xl border bg-background flex items-start justify-between gap-2'>
                      <div className='min-w-0 flex-1'>
                        <span className='text-[10px] uppercase tracking-wider font-medium text-primary'>
                          {mem.category}
                        </span>
                        <p className='text-xs mt-0.5'>{mem.content}</p>
                      </div>
                      <button
                        type='button'
                        onClick={() => deleteMemory(mem.id)}
                        className='text-muted-foreground hover:text-destructive p-1 shrink-0'
                        title='Delete memory'
                      >
                        <Trash2 className='h-3.5 w-3.5' />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className='space-y-3'>
              <div className='flex gap-2'>
                <Input
                  placeholder='Search your memory, sources & chats...'
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className='h-9 text-xs'
                />
                <Button size='sm' className='h-9 px-3' onClick={handleSearch} disabled={searching}>
                  <Search className='h-3.5 w-3.5' />
                </Button>
              </div>
              <p className='text-[11px] text-muted-foreground'>
                Only searches chunks belonging to your account (RLS + user-scoped RAG).
              </p>
              <div className='space-y-2'>
                {searchResults.length === 0 ? (
                  <p className='text-xs text-muted-foreground text-center py-6'>
                    {searching ? 'Searching...' : 'Enter a query to search your indexed RAG memory.'}
                  </p>
                ) : (
                  searchResults.map((r) => (
                    <div key={r.id} className='p-3 rounded-xl border bg-background space-y-1'>
                      <div className='flex items-center justify-between gap-2'>
                        <span className='text-xs font-medium truncate'>{r.title}</span>
                        <span className='text-[10px] uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0'>
                          {r.sourceType}
                        </span>
                      </div>
                      <p className='text-xs text-muted-foreground leading-relaxed'>{r.content}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
