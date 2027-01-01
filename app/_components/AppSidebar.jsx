"use client"
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar"
import { SignInButton, useUser } from "@clerk/nextjs";
import { MessageSquare, Moon, Plus, Settings, Sun, Trash2 } from "lucide-react";
import { useTheme } from "next-themes";
import Image from "next/image";
import { useContext, useEffect, useState } from "react";
import moment from "moment/moment";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import axios from "axios";
import { AiSelectedModelContext } from "@/context/AiSelectedModelContext";
import { toast } from "sonner";

export function AppSidebar() {
  const { theme, setTheme } = useTheme();
  const { user } = useUser();
  const { state } = useSidebar();
  const isCollapsed = state === 'collapsed';
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeChatId = searchParams.get('chatId');

  const [chatHistory, setChatHistory] = useState([]);
  const { chatListVersion } = useContext(AiSelectedModelContext);

  useEffect(() => {
    if (user) {
      GetChatHistory();
    } else {
      setChatHistory([]);
    }
  }, [user, chatListVersion]);

  const GetChatHistory = async () => {
    try {
      const res = await axios.get('/api/chat-history');
      setChatHistory(res?.data?.chats ?? []);
    } catch (err) {
      console.error('Failed to load chat history', err);
    }
  }

  const handleDeleteChat = async (e, chatId) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await axios.delete(`/api/chat-history/${encodeURIComponent(chatId)}`);
      setChatHistory((prev) => prev.filter((c) => c.chatId !== chatId));
      toast.success('Chat deleted');
      if (activeChatId === chatId) {
        router.push('/');
      }
    } catch (err) {
      console.error('Failed to delete chat', err);
      toast.error('Failed to delete chat');
    }
  }

  const GetLastUserMessageFromChat = (chat) => {
    const allMessages = Object.values(chat.messages || {}).flat();
    const userMessages = allMessages.filter(msg => msg.role === 'user');
    const lastUserMsg = userMessages[userMessages.length - 1]?.content || 'Untitled chat';
    const lastUpdated = chat.lastUpdated || Date.now();
    const formattedDate = moment(lastUpdated).fromNow();

    return {
      chatId: chat.chatId,
      message: lastUserMsg,
      lastMsgDate: formattedDate
    };
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className={isCollapsed ? "flex flex-col items-center gap-2 py-2" : "p-3"}>
          <div className={`flex items-center ${isCollapsed ? 'flex-col gap-2' : 'justify-between'}`}>
            <Link href='/' className="flex items-center gap-2.5" title="OmniFuse AI">
              <Image src={'/logo.svg'} alt="Logo" width={32} height={32} className="w-8 h-8 shrink-0" />
              {!isCollapsed && (
                <h2 className="font-bold text-lg tracking-tight truncate">OmniFuse AI</h2>
              )}
            </Link>

            {!isCollapsed && (
              <Button
                variant={'ghost'}
                size={'icon'}
                className="h-8 w-8"
                onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                title='Toggle theme'
              >
                {theme === 'light' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
            )}
          </div>

          {user ? (
            <Link href={'/'} className={isCollapsed ? '' : 'block mt-4'}>
              <Button
                className={isCollapsed ? 'h-9 w-9 p-0 rounded-xl' : 'w-full rounded-xl'}
                size={isCollapsed ? 'icon' : 'default'}
                title='New Chat'
              >
                <Plus className="h-4 w-4" />
                {!isCollapsed && <span className="ml-1.5">New Chat</span>}
              </Button>
            </Link>
          ) : (
            <SignInButton mode="modal">
              <Button
                className={isCollapsed ? 'h-9 w-9 p-0 rounded-xl' : 'mt-4 w-full rounded-xl'}
                size={isCollapsed ? 'icon' : 'default'}
                title='New Chat'
              >
                <Plus className="h-4 w-4" />
                {!isCollapsed && <span className="ml-1.5">New Chat</span>}
              </Button>
            </SignInButton>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-1.5 py-2">
              {chatHistory.slice(0, 8).map((chat) => {
                const summary = GetLastUserMessageFromChat(chat);
                const isActive = activeChatId === chat.chatId;
                return (
                  <Link href={'/?chatId=' + chat.chatId} key={chat.chatId} title={summary.message}>
                    <Button
                      variant={isActive ? 'secondary' : 'ghost'}
                      size="icon"
                      className="h-9 w-9 rounded-xl"
                    >
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className={'px-3 py-2'}>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 px-2">
                Recent Chats
              </h2>
              {!user && <p className="text-xs text-muted-foreground px-2">Sign in to save chats.</p>}

              {user && chatHistory.length === 0 && (
                <p className="text-xs text-muted-foreground px-2">No saved chats yet.</p>
              )}

              <div className="space-y-1">
                {chatHistory.map((chat) => {
                  const summary = GetLastUserMessageFromChat(chat);
                  const isActive = activeChatId === chat.chatId;
                  return (
                    <Link href={'/?chatId=' + chat.chatId} key={chat.chatId} className="block group">
                      <div className={`px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors ${isActive ? 'bg-muted font-medium' : 'hover:bg-muted/60'}`}>
                        <div className="min-w-0 flex-1">
                          <h2 className="text-sm line-clamp-1">{summary.message}</h2>
                          <h2 className="text-[11px] text-muted-foreground">{summary.lastMsgDate}</h2>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteChat(e, chat.chatId)}
                          className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity p-1 rounded-md hover:bg-background"
                          title="Delete chat"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className={isCollapsed ? "flex justify-center py-2 border-t" : "p-3 border-t"}>
          <Link href='/settings' className={isCollapsed ? '' : 'block'} title='Settings'>
            <Button
              size={isCollapsed ? 'icon' : 'default'}
              className={
                isCollapsed
                  ? `h-9 w-9 rounded-xl ${pathname === '/settings' ? 'bg-muted' : ''}`
                  : `w-full justify-start gap-2 rounded-xl ${pathname === '/settings' ? 'bg-muted font-medium' : ''}`
              }
              variant={'ghost'}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>Settings</span>}
            </Button>
          </Link>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}
