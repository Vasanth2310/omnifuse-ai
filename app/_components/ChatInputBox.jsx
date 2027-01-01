"use client"
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Switch } from '@/components/ui/switch'
import {
    Download,
    FileText,
    Film,
    Image as ImageIcon,
    Loader,
    Paperclip,
    Send,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    X,
} from 'lucide-react'
import Image from 'next/image'
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react'
import AiMultiModels from './AiMultiModels'
import { AiSelectedModelContext } from '@/context/AiSelectedModelContext';
import AiModelList from '@/shared/AiModelList';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { useAuth, useUser } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const MAX_CONTEXT_MESSAGES = 12;

const RESEARCH_PROMPTS = [
    "Summarize my active sources with citations",
    "Extract key claims, evidence & gaps",
    "Generate 5 critical study questions",
    "Compare findings and highlight contradictions",
];

function formatFileSize(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ChatInputBox() {
    const [userInput, setUserInput] = useState("");
    const [attachments, setAttachments] = useState([]);
    const [minimizedModels, setMinimizedModels] = useState({});
    const [modelMenuOpen, setModelMenuOpen] = useState(false);
    const [strictGrounding, setStrictGrounding] = useState(true);

    const fileInputRef = useRef(null);
    const {
        aiSelectedModels,
        setAiSelectedModels,
        messages,
        setMessages,
        refreshChatList,
        activeSourcesCount,
    } = useContext(AiSelectedModelContext);
    const { user } = useUser();
    const [chatId, setChatId] = useState();
    const params = useSearchParams();
    const [loading, setLoading] = useState(false);
    const [fusing, setFusing] = useState(false);
    const [fusedResult, setFusedResult] = useState(null);
    const { has } = useAuth();

    const isUnlimited = typeof has === 'function'
        ? has({ plan: 'unlimited_plan' })
        : user?.publicMetadata?.plan === 'unlimited_plan';

    const visibleModelDefs = useMemo(
        () => AiModelList.filter((m) => !m.premium || isUnlimited),
        [isUnlimited]
    );

    useEffect(() => {
        const chatId_ = params.get('chatId')
        setFusedResult(null);
        if (chatId_) {
            setChatId(chatId_);
            if (user) {
                GetMessages(chatId_);
            }
        } else {
            setMessages({});
            setChatId(uuidv4());
        }
    }, [params, user])

    const handleToggleMinimize = (modelKey) => {
        setMinimizedModels((prev) => ({
            ...prev,
            [modelKey]: !prev[modelKey],
        }));
    };

    const handleToggleModelSelection = (modelKey, checked) => {
        const modelDef = AiModelList.find((m) => m.model === modelKey);
        const defaultSub = modelDef?.subModel?.find((s) => !s.premium || isUnlimited)?.id ?? '';
        setAiSelectedModels((prev) => ({
            ...prev,
            [modelKey]: {
                ...(prev?.[modelKey] ?? {}),
                enable: checked,
                modelId: prev?.[modelKey]?.modelId ?? defaultSub,
            },
        }));
    };

    const handleFileSelect = async (event) => {
        const files = Array.from(event.target.files || []);
        event.target.value = '';
        if (files.length === 0) return;

        const processed = await Promise.all(
            files.map(async (file) => {
                const isImage = file.type.startsWith('image/');
                const isVideo = file.type.startsWith('video/');
                const isText =
                    file.type.startsWith('text/') ||
                    /\.(txt|md|csv|json|log|py|js|ts|jsx|tsx)$/i.test(file.name);

                let dataUrl = null;
                let textContent = null;

                if (isImage && file.size <= 4 * 1024 * 1024) {
                    dataUrl = await new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(reader.result);
                        reader.onerror = () => resolve(null);
                        reader.readAsDataURL(file);
                    });
                } else if (isText) {
                    textContent = (await file.text()).slice(0, 12000);
                }

                return {
                    id: uuidv4(),
                    name: file.name,
                    type: file.type || (isVideo ? 'video' : 'document'),
                    sizeLabel: formatFileSize(file.size),
                    isImage,
                    isVideo,
                    dataUrl,
                    textContent,
                };
            })
        );

        setAttachments((prev) => [...prev, ...processed]);
        toast.success(`Attached ${processed.length} file${processed.length > 1 ? 's' : ''}`);
    };

    const removeAttachment = (id) => {
        setAttachments((prev) => prev.filter((a) => a.id !== id));
    };

    const buildContextMessages = (parentModel, newPrompt) => {
        const history = (messages?.[parentModel] ?? [])
            .filter((m) => !m.loading && !m.isError && m.content)
            .slice(-MAX_CONTEXT_MESSAGES)
            .map((m) => ({ role: m.role, content: m.content }));
        return [...history, { role: "user", content: newPrompt }];
    };

    const callModel = async (parentModel, modelId, contextMessages, sendAttachments = []) => {
        try {
            const result = await axios.post("/api/ai-multi-model", {
                model: modelId,
                msg: contextMessages,
                parentModel,
                attachments: sendAttachments,
                strictGrounding,
            });

            const { aiResponse, model, modelId: usedModelId, usedFallback, ragCitations } = result.data;

            setMessages((prev) => {
                const updated = [...(prev?.[parentModel] ?? [])];
                const loadingIndex = updated.findIndex((m) => m.loading);

                const assistantMsg = {
                    role: "assistant",
                    content: aiResponse,
                    model,
                    modelId: usedModelId,
                    usedFallback: Boolean(usedFallback),
                    ragCitations: Array.isArray(ragCitations) ? ragCitations : [],
                    loading: false,
                    isError: false,
                };

                if (loadingIndex !== -1) {
                    updated[loadingIndex] = assistantMsg;
                } else {
                    updated.push(assistantMsg);
                }

                return { ...prev, [parentModel]: updated };
            });
        } catch (err) {
            console.error(err);
            const errorMsg =
                err?.response?.data?.error ??
                "Error fetching response. Please try again.";

            setMessages((prev) => {
                const updated = [...(prev?.[parentModel] ?? [])];
                const loadingIndex = updated.findIndex((m) => m.loading);

                const errBubble = {
                    role: "assistant",
                    content: errorMsg,
                    model: parentModel,
                    loading: false,
                    isError: true,
                };

                if (loadingIndex !== -1) {
                    updated[loadingIndex] = errBubble;
                } else {
                    updated.push(errBubble);
                }

                return { ...prev, [parentModel]: updated };
            });
        }
    };

    const sendPrompt = async (promptText) => {
        const trimmed = (promptText ?? userInput).trim();
        if ((!trimmed && attachments.length === 0) || loading) return;

        if (!user) {
            toast.error('Please sign in to send messages');
            return;
        }

        const visibleKeys = new Set(visibleModelDefs.map((m) => m.model));
        // Runs ALL selected models — including minimized ones in the background!
        const enabledEntries = Object.entries(aiSelectedModels || {}).filter(
            ([key, info]) => visibleKeys.has(key) && info?.modelId && info?.enable !== false
        );

        if (enabledEntries.length === 0) {
            toast.error('Select at least one AI model using the Models button');
            return;
        }

        setLoading(true);
        setFusedResult(null);

        if (!isUnlimited) {
            try {
                const result = await axios.post('/api/user-remaining-msg', { token: 1 });
                if (result?.data?.allowed === false || result?.data?.remainingToken < 0) {
                    toast.error('Maximum daily limit exceeded');
                    setLoading(false);
                    return;
                }
            } catch (err) {
                console.error('Quota check failed', err);
                toast.error('Could not verify message quota');
                setLoading(false);
                return;
            }
        }

        const effectivePrompt = trimmed || "Analyze the attached file(s) in detail.";
        const currentAttachments = [...attachments];
        const attachmentNames = currentAttachments.map((a) => a.name);

        const contextByModel = {};
        enabledEntries.forEach(([parentModel]) => {
            contextByModel[parentModel] = buildContextMessages(parentModel, effectivePrompt);
        });

        setMessages((prev) => {
            const updated = { ...prev };
            enabledEntries.forEach(([parentModel]) => {
                updated[parentModel] = [
                    ...(updated[parentModel] ?? []),
                    { role: "user", content: effectivePrompt, attachmentNames },
                    { role: "assistant", content: "Thinking...", model: parentModel, loading: true },
                ];
            });
            return updated;
        });

        setUserInput("");
        setAttachments([]);

        await Promise.allSettled(
            enabledEntries.map(([parentModel, modelInfo]) =>
                callModel(parentModel, modelInfo.modelId, contextByModel[parentModel], currentAttachments)
            )
        );

        setLoading(false);
    };

    const handleRetryModel = async (parentModel) => {
        const modelInfo = aiSelectedModels?.[parentModel];
        if (!modelInfo?.modelId) return;

        const existing = messages?.[parentModel] ?? [];
        const lastUser = [...existing].reverse().find((m) => m.role === 'user');
        if (!lastUser?.content) return;

        setMessages((prev) => {
            const updated = [...(prev?.[parentModel] ?? [])];
            if (updated.length > 0 && updated[updated.length - 1]?.isError) {
                updated[updated.length - 1] = {
                    role: "assistant",
                    content: "Thinking...",
                    model: parentModel,
                    loading: true,
                };
            } else {
                updated.push({
                    role: "assistant",
                    content: "Thinking...",
                    model: parentModel,
                    loading: true,
                });
            }
            return { ...prev, [parentModel]: updated };
        });

        const historyBeforeLast = existing
            .filter((m) => !m.loading && !m.isError && m.content)
            .slice(-MAX_CONTEXT_MESSAGES)
            .map((m) => ({ role: m.role, content: m.content }));

        await callModel(parentModel, modelInfo.modelId, historyBeforeLast);
    };

    const hasAnyMessages = useMemo(() => {
        return Object.values(messages || {}).some((list) => Array.isArray(list) && list.length > 0);
    }, [messages]);

    const fuseCandidates = useMemo(() => {
        let latestPrompt = null;
        const responses = [];

        Object.entries(messages || {}).forEach(([modelKey, list]) => {
            if (!Array.isArray(list) || list.length === 0) return;
            const lastUser = [...list].reverse().find((m) => m.role === 'user' && m.content);
            const lastAssistant = [...list].reverse().find(
                (m) => m.role === 'assistant' && !m.loading && !m.isError && m.content
            );
            if (lastUser && lastAssistant) {
                latestPrompt = lastUser.content;
                responses.push({ model: modelKey, content: lastAssistant.content });
            }
        });

        return { prompt: latestPrompt, responses };
    }, [messages]);

    const handleFuse = async () => {
        if (fuseCandidates.responses.length < 2 || fusing) return;
        setFusing(true);
        try {
            const res = await axios.post('/api/fuse', {
                prompt: fuseCandidates.prompt,
                responses: fuseCandidates.responses,
            });
            setFusedResult(res.data);
        } catch (err) {
            console.error('Fuse failed', err);
            toast.error(err?.response?.data?.error ?? 'Failed to fuse responses');
        } finally {
            setFusing(false);
        }
    };

    const handleExportMarkdown = () => {
        const sections = [`# OmniFuse AI Research Export\n_Exported: ${new Date().toLocaleString()}_\n`];
        if (fusedResult?.fused) {
            sections.push(`## Synthesis (${fusedResult.modelId})\n\n${fusedResult.fused}\n`);
        }
        Object.entries(messages || {}).forEach(([modelKey, list]) => {
            if (!Array.isArray(list) || list.length === 0) return;
            sections.push(`## ${modelKey}\n`);
            list.forEach((m) => {
                if (!m.loading) {
                    sections.push(`**${m.role === 'user' ? 'User' : modelKey}:**\n${m.content}\n`);
                }
            });
        });

        const blob = new Blob([sections.join('\n')], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `omnifuse-research-${Date.now()}.md`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Exported research report as Markdown');
    };

    useEffect(() => {
        if (messages && Object.keys(messages).length > 0 && !loading) {
            SaveMessages();
        }
    }, [messages, loading]);

    const SaveMessages = async () => {
        const hasAnyUserMessage = Object.values(messages || {}).some(modelMsgs =>
            Array.isArray(modelMsgs) && modelMsgs.some(m => m.role === 'user' && m.content && m.content.trim())
        );

        if (!hasAnyUserMessage || !chatId || !user?.primaryEmailAddress?.emailAddress) return;

        try {
            await axios.post('/api/chat-history', {
                chatId,
                messages,
                lastUpdated: Date.now()
            });
            refreshChatList?.();
        } catch (err) {
            console.error('Failed to save chat history', err);
        }
    }

    const GetMessages = async (targetChatId) => {
        try {
            const res = await axios.get(`/api/chat-history/${encodeURIComponent(targetChatId)}`);
            setMessages(res?.data?.chat?.messages ?? {});
        } catch (err) {
            console.error('Failed to load chat history', err);
        }
    }

    const handleKeyDown = (event) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            sendPrompt();
        }
    }

    return (
        <div className='flex flex-col min-h-[calc(100vh-56px)]'>
            <AiMultiModels
                onRetryModel={handleRetryModel}
                minimizedModels={minimizedModels}
                onToggleMinimize={handleToggleMinimize}
            />

            {/* Fused / Compared answer panel */}
            {fusedResult?.fused && (
                <div className='mx-auto w-full max-w-4xl px-4 pt-3'>
                    <div className='border rounded-2xl p-4 bg-muted/40 shadow-sm'>
                        <div className='flex items-center justify-between mb-2'>
                            <div className='flex items-center gap-2 font-semibold text-sm'>
                                <Sparkles className='h-4 w-4 text-purple-600' />
                                <span>OmniFuse Synthesis</span>
                                <span className='text-xs font-normal text-muted-foreground'>
                                    ({fusedResult.modelId})
                                </span>
                            </div>
                            <div className='flex items-center gap-1'>
                                <Button variant='ghost' size='sm' className='h-7 text-xs' onClick={handleExportMarkdown}>
                                    <Download className='h-3.5 w-3.5 mr-1' /> Export .md
                                </Button>
                                <button
                                    type='button'
                                    onClick={() => setFusedResult(null)}
                                    className='text-muted-foreground hover:text-foreground rounded-md p-1 hover:bg-muted transition-colors'
                                    title='Close synthesis'
                                >
                                    <X className='h-4 w-4' />
                                </button>
                            </div>
                        </div>
                        <div className='prose prose-sm dark:prose-invert max-w-none max-h-[260px] overflow-auto'>
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {fusedResult.fused}
                            </ReactMarkdown>
                        </div>
                    </div>
                </div>
            )}

            {/* Prompt Composer */}
            <div className='sticky bottom-0 w-full flex flex-col items-center px-4 py-3 bg-background/95 backdrop-blur border-t gap-2'>
                {/* Research Starter Chips */}
                {(!hasAnyMessages || activeSourcesCount > 0) && !loading && attachments.length === 0 && (
                    <div className='flex flex-wrap justify-center gap-1.5 max-w-4xl'>
                        {RESEARCH_PROMPTS.map((prompt) => (
                            <button
                                key={prompt}
                                type='button'
                                onClick={() => sendPrompt(prompt)}
                                className='text-[11px] px-2.5 py-1 rounded-full border bg-background hover:bg-muted text-muted-foreground hover:text-foreground transition-colors'
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>
                )}

                {/* Attachment Preview Chips */}
                {attachments.length > 0 && (
                    <div className='flex flex-wrap gap-2 w-full max-w-3xl'>
                        {attachments.map((att) => (
                            <div
                                key={att.id}
                                className='flex items-center gap-2 px-2.5 py-1.5 rounded-xl border bg-muted/40 text-xs max-w-[240px]'
                            >
                                {att.isImage && att.dataUrl ? (
                                    <img src={att.dataUrl} alt={att.name} className='h-6 w-6 rounded object-cover shrink-0' />
                                ) : att.isVideo ? (
                                    <Film className='h-4 w-4 text-muted-foreground shrink-0' />
                                ) : att.isImage ? (
                                    <ImageIcon className='h-4 w-4 text-muted-foreground shrink-0' />
                                ) : (
                                    <FileText className='h-4 w-4 text-muted-foreground shrink-0' />
                                )}
                                <span className='truncate'>{att.name}</span>
                                <button
                                    type='button'
                                    onClick={() => removeAttachment(att.id)}
                                    className='text-muted-foreground hover:text-foreground shrink-0'
                                >
                                    <X className='h-3.5 w-3.5' />
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                <div className='w-full max-w-3xl border rounded-2xl shadow-sm p-2.5 pl-3 bg-background flex items-center gap-1.5 focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary/40 transition-all'>
                    {/* Upload images / video / documents */}
                    <input
                        ref={fileInputRef}
                        type='file'
                        multiple
                        accept='image/*,video/*,.pdf,.doc,.docx,.txt,.md,.csv,.json'
                        className='hidden'
                        onChange={handleFileSelect}
                    />
                    <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='h-9 w-9 rounded-xl shrink-0'
                        onClick={() => fileInputRef.current?.click()}
                        title='Upload images, video, or documents'
                        disabled={loading}
                    >
                        <Paperclip className='h-4 w-4' />
                    </Button>

                    {/* Model Selection Menu */}
                    <Dialog open={modelMenuOpen} onOpenChange={setModelMenuOpen}>
                        <DialogTrigger asChild>
                            <Button
                                type='button'
                                variant='outline'
                                size='sm'
                                className='h-9 text-xs rounded-xl gap-1.5 shrink-0'
                                title='Select models to compare'
                            >
                                <SlidersHorizontal className='h-3.5 w-3.5' />
                                <span className='hidden sm:inline'>Models</span>
                            </Button>
                        </DialogTrigger>
                        <DialogContent className='sm:max-w-md'>
                            <DialogHeader>
                                <DialogTitle>Select AI Models</DialogTitle>
                                <DialogDescription>
                                    Choose which models to run simultaneously. Minimized models still run in the background.
                                </DialogDescription>
                            </DialogHeader>
                            <div className='space-y-2 pt-2'>
                                {visibleModelDefs.map((model) => {
                                    const enabled = Boolean(aiSelectedModels?.[model.model]?.enable);
                                    return (
                                        <div
                                            key={model.model}
                                            className='flex items-center justify-between p-3 rounded-xl border bg-muted/20'
                                        >
                                            <div className='flex items-center gap-3'>
                                                <Image src={model.icon} alt={model.model} width={24} height={24} />
                                                <div>
                                                    <p className='text-sm font-medium'>{model.model}</p>
                                                    <p className='text-xs text-muted-foreground'>
                                                        {model.subModel.filter((s) => !s.premium || isUnlimited).length} model option(s)
                                                    </p>
                                                </div>
                                            </div>
                                            <Switch
                                                checked={enabled}
                                                onCheckedChange={(checked) => handleToggleModelSelection(model.model, checked)}
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        </DialogContent>
                    </Dialog>

                    <input
                        type='text'
                        placeholder={
                            activeSourcesCount > 0
                                ? `Ask across ${activeSourcesCount} active source(s)... (Enter to send)`
                                : 'Ask anything for research & analysis... (Enter to send)'
                        }
                        className='border-0 outline-none flex-1 bg-transparent text-sm py-1.5 px-1 min-w-0'
                        value={userInput}
                        onChange={(event) => setUserInput(event.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={loading}
                    />

                    <Button
                        type='button'
                        variant={strictGrounding ? 'secondary' : 'ghost'}
                        size='icon'
                        className={`h-9 w-9 rounded-xl shrink-0 ${strictGrounding ? 'text-green-700 dark:text-green-400' : 'text-muted-foreground'}`}
                        onClick={() => setStrictGrounding((v) => !v)}
                        title={
                            strictGrounding
                                ? 'Strict RAG Grounding ON (low temperature, anti-hallucination citations). Click to toggle.'
                                : 'Strict RAG Grounding OFF (allows broader general knowledge). Click to toggle.'
                        }
                    >
                        <ShieldCheck className='h-4 w-4' />
                    </Button>

                    {hasAnyMessages && (
                        <Button
                            type='button'
                            variant='ghost'
                            size='icon'
                            className='h-9 w-9 rounded-xl shrink-0 hidden sm:inline-flex'
                            onClick={handleExportMarkdown}
                            title='Export research report (.md)'
                        >
                            <Download className='h-4 w-4' />
                        </Button>
                    )}

                    {fuseCandidates.responses.length >= 2 && (
                        <Button
                            variant={'outline'}
                            size={'sm'}
                            onClick={handleFuse}
                            disabled={fusing || loading}
                            className='h-9 text-xs rounded-xl shrink-0'
                        >
                            {fusing ? (
                                <Loader className='h-3.5 w-3.5 mr-1 animate-spin' />
                            ) : (
                                <Sparkles className='h-3.5 w-3.5 mr-1 text-purple-600' />
                            )}
                            Fuse
                        </Button>
                    )}

                    <Button
                        size={'icon'}
                        className={'h-9 w-9 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground shrink-0'}
                        onClick={() => sendPrompt()}
                        disabled={loading || (!userInput.trim() && attachments.length === 0)}
                    >
                        {loading ? <Loader className='h-4 w-4 animate-spin' /> : <Send className='h-4 w-4' />}
                    </Button>
                </div>
            </div>
        </div>
    )
}

export default ChatInputBox
