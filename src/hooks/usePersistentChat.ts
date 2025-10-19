// src/hooks/usePersistentChat.ts - ENHANCED WITH STABLE SESSION STORAGE
import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { apiService } from '../services/api'
import type { ChatSettings } from '../types'
import { usePersistentSessionStorage } from './usePersistentSessionStorage' // ✅ ADD THIS IMPORT

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  isStreaming?: boolean
  threadId?: string
}

export interface ChatThread {
  id: string
  title: string
  messages: ChatMessage[]
  archived: boolean
  createdAt: Date
  updatedAt: Date
}

export function usePersistentChat(projectId: string, isAuthenticated: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [currentThreadId, setCurrentThreadId] = useState<string | undefined>()
  const [isLoading, setIsLoading] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  
  // ✅ REPLACE: Use persistent storage hook instead of useRef
  const sessionStorage = usePersistentSessionStorage(projectId)

  // ✅ REPLACE: Use storage methods instead of useRef
  const getOrCreateSessionId = useCallback(() => {
    return sessionStorage.getOrCreateSession()
  }, [sessionStorage])

  // ✅ REPLACE: Use storage reset method
  const resetSession = useCallback(() => {
    console.log('🔄 Resetting session ID')
    sessionStorage.resetSession()
    setCurrentThreadId(undefined)
    setMessages([])
  }, [sessionStorage])

  // Load thread messages function
  const loadThreadMessages = useCallback(async (threadId: string) => {
    try {
      const { data: messageData, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true })

      if (!error && messageData) {
        const formattedMessages: ChatMessage[] = messageData.map(msg => ({
          id: msg.id,
          role: msg.role as 'user' | 'assistant',
          content: msg.content,
          timestamp: new Date(msg.created_at),
          threadId: msg.thread_id,
        }))
        
        setMessages(formattedMessages)
      }
    } catch (error) {
      console.error('Error loading messages:', error)
    }
  }, [])

  // Load threads from backend when authenticated
  const loadThreads = useCallback(async () => {
    if (!isAuthenticated) return
    
    try {
      const { data: threadData, error } = await supabase
        .from('chat_threads')
        .select('*')
        .eq('project_id', projectId)
        .order('updated_at', { ascending: false })

      if (!error && threadData) {
        const formattedThreads: ChatThread[] = threadData.map(thread => ({
          id: thread.id,
          title: thread.title || 'Untitled Chat',
          messages: [],
          archived: thread.archived || false,
          createdAt: new Date(thread.created_at),
          updatedAt: new Date(thread.updated_at || thread.created_at),
        }))
        
        setThreads(formattedThreads)
        
        if (currentThreadId) {
          await loadThreadMessages(currentThreadId)
        }
      }
    } catch (error) {
      console.error('Error loading threads:', error)
    }
  }, [isAuthenticated, projectId, currentThreadId, loadThreadMessages])

  // Check authentication state
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
      } catch (err) {
        console.warn('Auth check failed:', err)
      }
    }

    checkAuth()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        loadThreads()
      } else if (event === 'SIGNED_OUT') {
        setThreads([])
        resetSession()
      }
    })

    return () => subscription.unsubscribe()
  }, [loadThreads, resetSession])

  // Load threads when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      loadThreads()
    }
  }, [isAuthenticated, loadThreads])

  // Create new thread with session reset
  const createNewThread = async (): Promise<string | null> => {
    console.log('🆕 Creating new thread for project:', projectId)
    
    // ✅ Reset session for new conversation
    resetSession()
    
    // Local fallback for non-authenticated users
    if (!isAuthenticated) {
      const localThreadId = `local-${Date.now()}`
      const newThread: ChatThread = {
        id: localThreadId,
        title: 'New Chat',
        messages: [],
        archived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      
      setThreads([newThread, ...threads])
      setCurrentThreadId(localThreadId)
      return localThreadId
    }

    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        console.warn('No session found, creating local thread')
        const localThreadId = `local-${Date.now()}`
        const newThread: ChatThread = {
          id: localThreadId,
          title: 'New Chat',
          messages: [],
          archived: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        }
        
        setThreads([newThread, ...threads])
        setCurrentThreadId(localThreadId)
        return localThreadId
      }

      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('auth_id', session.user.id)
        .single()

      if (!userData) {
        throw new Error('User not found')
      }

      const threadId = `thread_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      
      const { data: thread, error } = await supabase
        .from('chat_threads')
        .insert({
          id: threadId,
          user_id: userData.id,
          project_id: projectId,
          title: 'New Chat',
        })
        .select()
        .single()

      if (!error && thread) {
        const newThread: ChatThread = {
          id: thread.id,
          title: thread.title || 'New Chat',
          messages: [],
          archived: false,
          createdAt: new Date(thread.created_at),
          updatedAt: new Date(thread.created_at),
        }
        
        setThreads([newThread, ...threads])
        setCurrentThreadId(thread.id)
        
        console.log('✅ Thread created:', thread.id)
        return thread.id
      } else {
        throw new Error(error?.message || 'Failed to create thread')
      }
    } catch (error: any) {
      console.error('❌ Error creating thread:', error)
      
      const localThreadId = `local-${Date.now()}`
      const newThread: ChatThread = {
        id: localThreadId,
        title: 'New Chat',
        messages: [],
        archived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      
      setThreads([newThread, ...threads])
      setCurrentThreadId(localThreadId)
      return localThreadId
    }
  }

  const selectThread = (threadId: string) => {
    // Reset session when switching threads
    resetSession()
    setCurrentThreadId(threadId)
    
    const thread = threads.find(t => t.id === threadId)
    if (thread) {
      if (isAuthenticated && !threadId.startsWith('local-')) {
        loadThreadMessages(threadId)
      } else {
        setMessages(thread.messages || [])
      }
    }
  }

  // ✅ ENHANCED: Send chat message with localStorage-persisted session
  const sendChatMessage = async (content: string, settings?: any): Promise<void> => {
    if (!content.trim() || isSending) return

    setIsSending(true)
    setError(null)

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}-user`,
      content,
      role: 'user',
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])

    try {
      // Get or create thread_id for database storage
      let currentThread = currentThreadId
      
      if (!currentThread) {
        console.log('🆕 Creating new thread for conversation')
        currentThread = await createNewThread()
        if (!currentThread) {
          throw new Error('Failed to create chat thread')
        }
      }

      // ✅ CRITICAL: Get stable session ID from localStorage
      const stableSessionId = getOrCreateSessionId()

      // ✅ Update activity timestamp
      sessionStorage.updateSessionActivity()

      console.group('💬 CONVERSATION CONTEXT')
      console.log('📋 Message number:', messages.length + 1)
      console.log('🆔 Thread ID (database):', currentThread)
      console.log('🔑 Session ID (backend):', stableSessionId)
      console.log('💾 Session persisted in localStorage')
      console.log('📜 Previous messages:', messages.length)
      console.groupEnd()

      // Send with stable session_id
      const response = await apiService.sendChatMessage({
        message: content,
        project_id: projectId,
        thread_id: currentThread,
        session_id: stableSessionId, // ✅ From localStorage!
        model_name: settings?.model_name || 'gpt-4o-mini',
        model_provider: settings?.model_provider || 'azure_openai',
        temperature: settings?.temperature ?? 0.7,
        max_tokens: settings?.max_tokens || 2000,
        context_window: settings?.context_window || 8000,
        graph_depth: settings?.graph_depth || 2,
      })

      if (!response.success) {
        console.error('❌ API error:', response.message)
        
        if (response.message?.includes('timeout') || response.message?.includes('Timeout')) {
          console.warn('⏰ Request timed out, but session preserved for retry')
          throw new Error('Request timed out. Please try sending your message again.')
        }
        
        throw new Error(response.message || 'Failed to send message')
      }

      console.log('✅ Message sent with stable session:', stableSessionId)
      console.log('📊 Processing time:', response.data?.processing_time_ms, 'ms')

      if (response.stream) {
        const reader = response.stream.getReader()
        const decoder = new TextDecoder()
        let assistantContent = ''

        const assistantMessage: ChatMessage = {
          id: `msg-${Date.now()}-assistant`,
          content: '',
          role: 'assistant',
          timestamp: new Date(),
        }

        setMessages(prev => [...prev, assistantMessage])

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value)
          assistantContent += chunk

          setMessages(prev =>
            prev.map(msg =>
              msg.id === assistantMessage.id
                ? { ...msg, content: assistantContent }
                : msg
            )
          )
        }

        // Save to database if authenticated
        if (isAuthenticated && currentThread && !currentThread.startsWith('local-')) {
          try {
            await supabase.from('chat_messages').insert({
              thread_id: currentThread,
              role: 'user',
              content: content,
              created_at: userMessage.timestamp.toISOString(),
            })

            await supabase.from('chat_messages').insert({
              thread_id: currentThread,
              role: 'assistant',
              content: assistantContent,
              created_at: new Date().toISOString(),
            })

            await supabase
              .from('chat_threads')
              .update({
                updated_at: new Date().toISOString(),
                title: threads.find(t => t.id === currentThread)?.title || content.substring(0, 50),
              })
              .eq('id', currentThread)
          } catch (dbError) {
            console.error('⚠️ Failed to save messages to database:', dbError)
          }
        }

        setThreads(prev =>
          prev.map(t =>
            t.id === currentThread
              ? {
                  ...t,
                  messages: [...(t.messages || []), userMessage, assistantMessage],
                  updatedAt: new Date(),
                }
              : t
          )
        )
      } else if (response.data?.content) {
        const assistantMessage: ChatMessage = {
          id: `msg-${Date.now()}-assistant`,
          content: response.data.content,
          role: 'assistant',
          timestamp: new Date(),
        }

        setMessages(prev => [...prev, assistantMessage])

        if (isAuthenticated && currentThread && !currentThread.startsWith('local-')) {
          try {
            await supabase.from('chat_messages').insert({
              thread_id: currentThread,
              role: 'user',
              content: content,
              created_at: userMessage.timestamp.toISOString(),
            })

            await supabase.from('chat_messages').insert({
              thread_id: currentThread,
              role: 'assistant',
              content: response.data.content,
              created_at: assistantMessage.timestamp.toISOString(),
            })

            await supabase
              .from('chat_threads')
              .update({
                updated_at: new Date().toISOString(),
                title: threads.find(t => t.id === currentThread)?.title || content.substring(0, 50),
              })
              .eq('id', currentThread)
          } catch (dbError) {
            console.error('⚠️ Failed to save messages to database:', dbError)
          }
        }

        setThreads(prev =>
          prev.map(t =>
            t.id === currentThread
              ? {
                  ...t,
                  messages: [...(t.messages || []), userMessage, assistantMessage],
                  updatedAt: new Date(),
                }
              : t
          )
        )
      }
    } catch (error: any) {
      console.error('❌ Error sending message:', error)
      setError(error.message || 'Failed to send message')
      
      setMessages(prev =>
        prev.filter(msg => msg.id !== userMessage.id)
      )
    } finally {
      setIsSending(false)
    }
  }

  const clearChat = () => {
    resetSession()
    setMessages([])
    
    if (currentThreadId) {
      setThreads(prev =>
        prev.map(thread =>
          thread.id === currentThreadId
            ? { ...thread, messages: [], updatedAt: new Date() }
            : thread
        )
      )
    }
  }

  const deleteThread = async (threadId: string) => {
    setThreads(prev => prev.filter(t => t.id !== threadId))
    
    if (currentThreadId === threadId) {
      resetSession()
      setCurrentThreadId(undefined)
      setMessages([])
    }

    if (isAuthenticated && !threadId.startsWith('local-')) {
      try {
        await supabase.from('chat_threads').delete().eq('id', threadId)
      } catch (error) {
        console.error('Error deleting thread:', error)
      }
    }
  }

  const renameThread = async (threadId: string, newTitle: string) => {
    setThreads(prev =>
      prev.map(t =>
        t.id === threadId
          ? { ...t, title: newTitle, updatedAt: new Date() }
          : t
      )
    )

    if (isAuthenticated && !threadId.startsWith('local-')) {
      try {
        await supabase
          .from('chat_threads')
          .update({ title: newTitle, updated_at: new Date().toISOString() })
          .eq('id', threadId)
      } catch (error) {
        console.error('Error renaming thread:', error)
      }
    }
  }

  const stopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
      setIsLoading(false)
    }
  }

  return {
    messages,
    threads,
    currentThreadId,
    activeThreadId: currentThreadId,
    activeMessages: messages,
    isAuthenticated,
    isLoading,
    isSending,
    error,
    sendMessage: sendChatMessage,
    sendChatMessage,
    clearChat,
    createNewThread,
    selectThread,
    deleteThread,
    renameThread,
    stopStreaming,
    loadThreads,
    // ✅ ENHANCED: Expose session management with localStorage
    resetSession,
    getCurrentSessionId: () => sessionStorage.getCurrentSession(),
  }
}