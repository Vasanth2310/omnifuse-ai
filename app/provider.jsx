"use client"
import React, { useEffect, useState } from 'react'
import { SidebarProvider } from "@/components/ui/sidebar"
import { AppSidebar } from "./_components/AppSidebar"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import AppHeader from './_components/AppHeader'
import ResearchNotebook from './_components/ResearchNotebook'
import { useUser } from '@clerk/nextjs'
import { DefaultModel } from '@/shared/AiModelsShared'
import { AiSelectedModelContext } from '@/context/AiSelectedModelContext'
import { UserDetailContext } from '@/context/UserDetailContext'

function Provider({
  children,
  ...props
}) {
  const { user } = useUser();
  const [aiSelectedModels, setAiSelectedModels] = useState(DefaultModel);
  const [userDetail, setUserDetail] = useState();
  const [messages, setMessages] = useState({});
  const [chatListVersion, setChatListVersion] = useState(0);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [activeSourcesCount, setActiveSourcesCount] = useState(0);
  const [memoriesCount, setMemoriesCount] = useState(0);

  const refreshChatList = () => setChatListVersion((v) => v + 1);

  useEffect(() => {
    if (user) {
      CreateNewUser();
    } else {
      setUserDetail(undefined);
      setActiveSourcesCount(0);
      setMemoriesCount(0);
    }
  }, [user]);

  useEffect(() => {
    if (user && userDetail && aiSelectedModels) {
      updateAiModelSelectionPref();
    }
  }, [aiSelectedModels, user]);

  const updateAiModelSelectionPref = async () => {
    if (!user?.primaryEmailAddress?.emailAddress) return;
    try {
      await fetch('/api/user', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedModelPref: aiSelectedModels })
      });
    } catch (err) {
      console.error('Failed to update model preferences', err);
    }
  };

  const CreateNewUser = async () => {
    try {
      const res = await fetch('/api/user', { method: 'POST' });
      if (!res.ok) return;
      const { user: userInfo, isNew } = await res.json();
      if (userInfo) {
        if (!isNew && userInfo.selectedModelPref) {
          setAiSelectedModels(userInfo.selectedModelPref);
        }
        setUserDetail(userInfo);
      }
    } catch (err) {
      console.error('Failed to load/create user', err);
    }
  };

  return (
    <NextThemesProvider
      {...props}
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <UserDetailContext.Provider value={{ userDetail, setUserDetail }}>
        <AiSelectedModelContext.Provider
          value={{
            aiSelectedModels,
            setAiSelectedModels,
            messages,
            setMessages,
            chatListVersion,
            refreshChatList,
            notebookOpen,
            setNotebookOpen,
            activeSourcesCount,
            setActiveSourcesCount,
            memoriesCount,
            setMemoriesCount,
          }}
        >
          <SidebarProvider>
            <AppSidebar />
            <div className='w-full min-w-0 flex flex-col'>
              <AppHeader />
              {children}
            </div>
            <ResearchNotebook />
          </SidebarProvider>
        </AiSelectedModelContext.Provider>
      </UserDetailContext.Provider>
    </NextThemesProvider>
  )
}

export default Provider
