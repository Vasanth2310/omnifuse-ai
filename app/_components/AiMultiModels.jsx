"use client"
import AiModelList from '@/shared/AiModelList'
import Image from 'next/image';
import React, { useContext, useState } from 'react'
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { BookOpen, Check, Copy, Loader, Maximize2, Minus, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AiSelectedModelContext } from '@/context/AiSelectedModelContext';
import { useUser, useAuth } from '@clerk/nextjs';
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { toast } from 'sonner';

function AiMultiModels({ onRetryModel, minimizedModels = {}, onToggleMinimize }) {
    const { user } = useUser();
    const { has } = useAuth();
    const [copiedKey, setCopiedKey] = useState(null);
    const { aiSelectedModels, setAiSelectedModels, messages } = useContext(AiSelectedModelContext);

    const isUnlimited = (typeof has === 'function')
        ? has({ plan: 'unlimited_plan' })
        : user?.publicMetadata?.plan === 'unlimited_plan';

    // Show only selected & plan-eligible models
    const visibleModels = AiModelList.filter(
        (m) => (!m.premium || isUnlimited) && aiSelectedModels?.[m.model]?.enable
    );

    const onSelectValue = (parentModel, value) => {
        setAiSelectedModels((prev) => ({
            ...prev,
            [parentModel]: {
                ...(prev?.[parentModel] ?? {}),
                modelId: value
            }
        }));
    };

    const handleCopy = async (key, text) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            toast.success('Copied to clipboard');
            setTimeout(() => setCopiedKey(null), 1500);
        } catch {
            toast.error('Failed to copy');
        }
    };

    if (visibleModels.length === 0) {
        return (
            <div className='flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground min-h-[420px] border-b bg-muted/10'>
                <Sparkles className='h-8 w-8 mb-3 opacity-60' />
                <p className='text-sm font-medium text-foreground'>No models selected</p>
                <p className='text-xs mt-1'>Use the <strong>Models</strong> button below to choose which AI models to compare.</p>
            </div>
        );
    }

    return (
        <div className='flex flex-1 min-h-[420px] h-[calc(100vh-205px)] border-b overflow-x-auto bg-muted/20'>
            {visibleModels.map((model) => {
                const isMinimized = Boolean(minimizedModels?.[model.model]);
                const freeSubModels = model.subModel.filter((s) => !s.premium);
                const premiumSubModels = model.subModel.filter((s) => s.premium);
                const selectedModelId =
                    aiSelectedModels?.[model.model]?.modelId ??
                    freeSubModels[0]?.id ??
                    premiumSubModels[0]?.id ??
                    '';
                const columnMessages = messages?.[model.model] ?? [];
                const isRunning = columnMessages.some((m) => m.loading);
                const assistantCount = columnMessages.filter((m) => m.role === 'assistant' && !m.loading).length;

                if (isMinimized) {
                    return (
                        <button
                            key={model.model}
                            type='button'
                            onClick={() => onToggleMinimize?.(model.model)}
                            title={`Restore ${model.model}${isRunning ? ' (running in background)' : ''}`}
                            className='w-[64px] flex-none border-r last:border-r-0 h-full flex flex-col items-center py-4 gap-3 bg-muted/40 hover:bg-muted/70 transition-colors cursor-pointer'
                        >
                            <div className='relative h-9 w-9 rounded-lg border bg-background flex items-center justify-center'>
                                <Image
                                    src={model.icon}
                                    alt={model.model}
                                    width={20}
                                    height={20}
                                    className='object-contain'
                                />
                                {isRunning ? (
                                    <span className='absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center'>
                                        <Loader className='h-2.5 w-2.5 animate-spin' />
                                    </span>
                                ) : assistantCount > 0 ? (
                                    <span className='absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-green-600 text-white text-[10px] font-semibold flex items-center justify-center'>
                                        {assistantCount}
                                    </span>
                                ) : null}
                            </div>
                            <Maximize2 className='h-3.5 w-3.5 text-muted-foreground' />
                            <span
                                className='text-[11px] font-medium text-muted-foreground tracking-wide'
                                style={{ writingMode: 'vertical-rl' }}
                            >
                                {model.model} {isRunning ? '• Running' : ''}
                            </span>
                        </button>
                    );
                }

                return (
                    <div
                        key={model.model}
                        className='flex flex-col border-r last:border-r-0 h-full overflow-hidden bg-background flex-1 min-w-[340px] transition-all duration-200'
                    >
                        {/* Column Header */}
                        <div className='flex w-full h-[62px] gap-2 items-center justify-between border-b px-4 bg-background/95 backdrop-blur shrink-0'>
                            <div className='flex items-center gap-3 min-w-0'>
                                <div className='relative h-8 w-8 rounded-lg border bg-muted/40 flex items-center justify-center shrink-0'>
                                    <Image
                                        src={model.icon}
                                        alt={model.model}
                                        width={20}
                                        height={20}
                                        className='object-contain'
                                    />
                                    {isRunning && (
                                        <span className='absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-primary animate-pulse' />
                                    )}
                                </div>

                                <Select
                                    value={selectedModelId}
                                    onValueChange={(value) => onSelectValue(model.model, value)}
                                >
                                    <SelectTrigger className="w-[195px] h-9 text-xs font-medium">
                                        <SelectValue placeholder={model.model} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {freeSubModels.length > 0 && (
                                            <SelectGroup className="px-1.5">
                                                <SelectLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                                    Free
                                                </SelectLabel>
                                                {freeSubModels.map((subModel) => (
                                                    <SelectItem key={subModel.id} value={subModel.id} className="text-xs">
                                                        {subModel.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectGroup>
                                        )}
                                        {isUnlimited && premiumSubModels.length > 0 && (
                                            <SelectGroup className="px-1.5">
                                                <SelectLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                                                    Premium
                                                </SelectLabel>
                                                {premiumSubModels.map((subModel) => (
                                                    <SelectItem key={subModel.id} value={subModel.id} className="text-xs">
                                                        {subModel.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectGroup>
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            <button
                                type='button'
                                onClick={() => onToggleMinimize?.(model.model)}
                                className='h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0'
                                title={`Minimize ${model.model} (keeps running in background)`}
                            >
                                <Minus className='h-4 w-4' />
                            </button>
                        </div>

                        {/* Column Body */}
                        <div className='flex-1 overflow-y-auto p-4 space-y-3'>
                            {columnMessages.length === 0 ? (
                                <div className='h-full flex flex-col items-center justify-center text-center px-6 text-muted-foreground select-none'>
                                    <div className='h-10 w-10 rounded-full border bg-muted/40 flex items-center justify-center mb-3'>
                                        <Sparkles className='h-4 w-4' />
                                    </div>
                                    <p className='text-sm font-medium text-foreground'>{model.model}</p>
                                    <p className='text-xs mt-1 max-w-[200px]'>
                                        Send a prompt below to analyze with {model.model}.
                                    </p>
                                </div>
                            ) : (
                                columnMessages.map((m, i) => {
                                    const copyId = `${model.model}-${i}`;
                                    const isUser = m.role === 'user';
                                    return (
                                        <div
                                            key={i}
                                            className={`rounded-xl px-3.5 py-2.5 text-sm shadow-2xs ${isUser
                                                ? "bg-primary text-primary-foreground ml-6"
                                                : m.isError
                                                    ? "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900"
                                                    : "bg-muted/60 text-foreground border"
                                                }`}
                                        >
                                            {!isUser && (
                                                <div className='flex items-center justify-between mb-1.5 gap-2'>
                                                    <span className='text-[11px] font-medium text-muted-foreground'>
                                                        {m.model ?? model.model}
                                                        {m.usedFallback && m.modelId ? ` · fallback` : ''}
                                                    </span>
                                                    {!m.loading && m.content && !m.isError && (
                                                        <button
                                                            type='button'
                                                            onClick={() => handleCopy(copyId, m.content)}
                                                            className='text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded'
                                                            title='Copy response'
                                                        >
                                                            {copiedKey === copyId ? (
                                                                <Check className='h-3.5 w-3.5 text-green-600' />
                                                            ) : (
                                                                <Copy className='h-3.5 w-3.5' />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                            {m.loading ? (
                                                <div className='flex gap-2 items-center text-muted-foreground py-1'>
                                                    <Loader className='h-3.5 w-3.5 animate-spin' />
                                                    <span className='text-xs'>Thinking...</span>
                                                </div>
                                            ) : (
                                                <div className={`max-w-none break-words leading-relaxed ${isUser ? '' : 'prose prose-sm dark:prose-invert'}`}>
                                                    {isUser ? (
                                                        <div>
                                                            <p className='whitespace-pre-wrap'>{m?.content ?? ''}</p>
                                                            {Array.isArray(m.attachmentNames) && m.attachmentNames.length > 0 && (
                                                                <p className='text-[11px] opacity-80 mt-1'>
                                                                    📎 {m.attachmentNames.join(', ')}
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                            {m?.content ?? ''}
                                                        </ReactMarkdown>
                                                    )}
                                                </div>
                                            )}
                                            {m.isError && onRetryModel && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="mt-2.5 h-7 text-xs bg-background"
                                                    onClick={() => onRetryModel(model.model)}
                                                >
                                                    <RotateCcw className='h-3 w-3 mr-1' /> Retry
                                                </Button>
                                            )}
                                            {!isUser && !m.loading && Array.isArray(m.ragCitations) && m.ragCitations.length > 0 && (
                                                <div className='mt-2.5 pt-2 border-t border-border/60'>
                                                    <div className='flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1'>
                                                        <BookOpen className='h-3 w-3' />
                                                        <span>Grounded Sources ({m.ragCitations.length})</span>
                                                    </div>
                                                    <div className='flex flex-wrap gap-1'>
                                                        {m.ragCitations.map((c, idx) => (
                                                            <span
                                                                key={idx}
                                                                title={`${c.sourceType.toUpperCase()} — ${c.snippet}`}
                                                                className='text-[10px] px-2 py-0.5 rounded-full border bg-background text-muted-foreground'
                                                            >
                                                                [{c.title}]
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export default AiMultiModels;
