// src/app/page.tsx - STABLE PRODUCTION VERSION (WITHOUT FILES TAB)
"use client"

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react"
import AuthModal from "../components/AuthModal"
import SettingsModal from "../components/SettingsModal"
import Sidebar from "../components/Sidebar"
import ChatView from "../components/ChatView"
import AdminView from "../components/AdminView"
import SuperAdminView from "../components/SuperAdminView"
import WorkspaceView from "../components/WorkspaceView"
import ProjectFilesView from "../components/ProjectFilesView"
import Header from "../components/Header"
import { useChatSettings } from "../hooks/useChatSettings"
import { useBackendConnection } from "../hooks/useBackendConnection"
import { usePersistentChat } from "../hooks/usePersistentChat"
import { useAdminPermissions } from "../hooks/useAdminPermissions"
import { useAuth } from "../hooks/useAuth"
import { useSessionMonitor } from "../hooks/useSessionMonitor"
import { apiService } from "../services/api"
import type { ChatSettings } from "../types"
import ErrorBoundary from "../components/ErrorBoundary"
import type { ChatMessage } from "../types"
import type { ChatMessage as PersistentChatMessage } from "../hooks/usePersistentChat"

declare global {
  interface Window {
    persistentChatSendMessage?: (message: string) => Promise<void>;
  }
}

export default function AIAssistant() {
  // Core state
  const [activeTab, setActiveTab] = useState<"chat" | "workspace" | "admin">("chat")
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [settingsModalOpen, setSettingsModalOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [currentThreadId, setCurrentThreadId] = useState<string | undefined>();
  const [threadTitle, setThreadTitle] = useState<string>("New Chat");
  
  // Super admin routing state with refs to prevent loops
  const [userType, setUserType] = useState<string | null>(null);
  const [userTypeLoading, setUserTypeLoading] = useState(false);
  const userTypeChecked = useRef(false); // ✅ Prevent multiple checks
  const isCheckingUserType = useRef(false); // ✅ Prevent concurrent checks
  
  // Project state - ENHANCED FOR CHAT INTEGRATION
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedProjectName, setSelectedProjectName] = useState<string>("");
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  
  // Chat state - ENHANCED
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  
  // Hooks
  const { user, isAuthenticated, isLoading: authLoading } = useAuth()
  const { chatSettings, saveSettings } = useChatSettings()
  const { isBackendConnected, connectionError, checkBackendConnection } = useBackendConnection()
  const { isAdmin } = useAdminPermissions(isAuthenticated)
  
  // Chat hooks - using selectedProjectId as project context
  const { 
    threads,
    activeThreadId,
    activeMessages,
    isLoading: chatLoading, 
    sendChatMessage: originalSendChatMessage, 
    createNewThread,
    selectThread,
    loadThreads,
  } = usePersistentChat(selectedProjectId || "default", isAuthenticated)

  // ✅ SESSION MONITORING - for tab synchronization (silent, no console spam)
  useSessionMonitor({
    onSessionExpired: useCallback(() => {
      setAuthModalOpen(false);
      setUserType(null);
      setUserTypeLoading(false);
      userTypeChecked.current = false;
      setSelectedProjectId(null);
      setSelectedProjectName("");
      setSelectedProject(null);
      setChatMessages([]);
    }, []),
    onSessionRestored: useCallback(() => {
      // Session restored, state preserved
    }, []),
    checkInterval: 60000, // Check every minute (less frequent)
  });

  // ✅ OPTIMIZED: Check user type ONCE when authenticated
  const checkUserType = useCallback(async () => {
    // Prevent multiple concurrent checks
    if (isCheckingUserType.current || userTypeChecked.current) {
      console.log('⭐️ Skipping user type check - already checked or in progress');
      return;
    }

    if (!isAuthenticated) {
      console.log('❌ Not authenticated, skipping user type check');
      return;
    }

    isCheckingUserType.current = true;
    setUserTypeLoading(true);

    try {
      console.log('🔍 Checking user type (ONE TIME)...');
      const userInfo = await apiService.getCurrentUserType();
      const detectedUserType = userInfo?.user_type || null;
      
      console.log('✅ User type detected:', detectedUserType);
      setUserType(detectedUserType);
      userTypeChecked.current = true; // ✅ Mark as checked
      
    } catch (error) {
      console.error('❌ Error checking user type:', error);
      setUserType(null);
    } finally {
      setUserTypeLoading(false);
      isCheckingUserType.current = false;
    }
  }, [isAuthenticated]);

  // ✅ OPTIMIZED: Only check user type ONCE when auth becomes true
  useEffect(() => {
    if (isAuthenticated && !userTypeChecked.current && !isCheckingUserType.current) {
      console.log('🔄 Authentication detected - checking user type once...');
      checkUserType();
    } else if (!isAuthenticated) {
      // Reset when logged out
      setUserType(null);
      setUserTypeLoading(false);
      userTypeChecked.current = false;
    }
  }, [isAuthenticated]); // ✅ Only depend on isAuthenticated

  // Message conversion helper
  const convertMessages = useCallback((persistentMessages: PersistentChatMessage[]): ChatMessage[] => {
    if (!persistentMessages || !Array.isArray(persistentMessages)) {
      return [];
    }
    return persistentMessages.map(msg => ({
      ...msg,
      timestamp: new Date(msg.timestamp)
    }));
  }, []);

  // Memoize chat messages to prevent unnecessary re-renders
  const memoizedChatMessages = useMemo(() => {
    return chatMessages.length > 0 ? chatMessages : convertMessages(activeMessages);
  }, [chatMessages, activeMessages, convertMessages]);

  // ENHANCED: Project-aware chat message handler
  const sendChatMessage = useCallback(async (message: string, settings: ChatSettings) => {
    if (isChatLoading) {
      console.warn('⚠️ Chat is already processing, ignoring request');
      return;
    }

    if (!selectedProjectId || !selectedProject) {
      console.error('❌ Cannot send message: No project selected');
      throw new Error('Please select a project from sources before sending a message');
    }

    console.log('🎯 Sending chat message with project:', selectedProjectName);
    setIsChatLoading(true);

    const userMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: message,
      timestamp: new Date(),
      threadId: currentThreadId,
    };

    const assistantMessage: ChatMessage = {
      id: `msg-${Date.now() + 1}`,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isStreaming: true,
      threadId: currentThreadId,
    };

    setChatMessages(prev => [...prev, userMessage, assistantMessage]);

    try {
      const response = await apiService.sendChatMessage({
        message,
        project_id: selectedProjectId,
        client_id: user?.user_metadata?.client_id,
        session_id: currentThreadId,
        model_name: settings.model_name,
        model_provider: settings.model_provider,
        temperature: settings.temperature,
        max_tokens: settings.max_tokens,
      });

      if (!response?.success) {
        throw new Error(response?.error || 'Failed to send message');
      }

      if (response?.stream) {
        const reader = response.stream.getReader();
        const decoder = new TextDecoder();
        let accumulatedText = '';

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value);
            accumulatedText += chunk;

            setChatMessages(prev =>
              prev.map(msg =>
                msg.id === assistantMessage.id
                  ? { ...msg, content: accumulatedText }
                  : msg
              )
            );
          }

          setChatMessages(prev =>
            prev.map(msg =>
              msg.id === assistantMessage.id
                ? { ...msg, content: accumulatedText, isStreaming: false }
                : msg
            )
          );
        } finally {
          reader.releaseLock();
        }
      } else {
        const content = response?.data?.content || 'No response received';
        setChatMessages(prev =>
          prev.map(msg =>
            msg.id === assistantMessage.id
              ? { ...msg, content, isStreaming: false }
              : msg
          )
        );
      }
    } catch (error: any) {
      console.error('❌ Chat message failed:', error);
      setChatMessages(prev =>
        prev.map(msg =>
          msg.id === assistantMessage.id
            ? { ...msg, content: `Error: ${error.message || 'Failed to send message'}`, isStreaming: false }
            : msg
        )
      );
      throw error;
    } finally {
      setIsChatLoading(false);
    }
  }, [selectedProjectId, selectedProjectName, selectedProject, currentThreadId, user]);

  const validateChatRequirements = useCallback((): { canChat: boolean; reason?: string } => {
    if (isChatLoading) {
      return { canChat: false, reason: 'Please wait for the current message to complete' };
    }
    if (!isAuthenticated) {
      return { canChat: false, reason: 'Please sign in to chat' };
    }
    if (!isBackendConnected) {
      return { canChat: false, reason: 'Backend connection required' };
    }
    if (!chatSettings.model_name) {
      return { canChat: false, reason: 'Please select a model in settings' };
    }
    if (!selectedProjectId) {
      return { canChat: false, reason: 'Please select a project from sources' };
    }
    return { canChat: true };
  }, [isChatLoading, isAuthenticated, isBackendConnected, chatSettings.model_name, selectedProjectId]);

  // ✅ OPTIMIZED: Only clear messages when project ID changes
  useEffect(() => {
    if (selectedProjectId) {
      console.log('📂 Project selected, clearing chat for:', selectedProjectName);
      setChatMessages([]);
    }
  }, [selectedProjectId]);

  // ✅ Mount handler
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // ✅ Backend connection check - only once
  useEffect(() => {
    if (isMounted) {
      checkBackendConnection();
    }
  }, [isMounted]);

  // ✅ Auto-open auth modal - with guard
  useEffect(() => {
    if (!authLoading && !isAuthenticated && !authModalOpen) {
      const timer = setTimeout(() => setAuthModalOpen(true), 1000);
      return () => clearTimeout(timer);
    }
  }, [authLoading, isAuthenticated, authModalOpen]);

  // Chat handlers
  const handleNewChat = useCallback(async () => {
    console.log('🔄 Starting new chat');
    setChatMessages([]);
    setCurrentThreadId(undefined);
    setThreadTitle("New Chat");
    
    if (isAuthenticated) {
      try {
        await createNewThread();
      } catch (error) {
        console.warn('Failed to create new thread:', error);
      }
    }
  }, [createNewThread, isAuthenticated]);

  const handleThreadSelect = useCallback((threadId: string | null, messages: ChatMessage[]) => {
    if (threadId === currentThreadId) return;
    
    if (threadId) {
      setCurrentThreadId(threadId);
      selectThread(threadId);
      setChatMessages(messages);
      
      if (messages.length > 0) {
        const title = `Chat from ${new Date(messages[0].timestamp).toLocaleDateString()}`;
        setThreadTitle(title);
      }
    } else {
      setCurrentThreadId(undefined);
      setThreadTitle("New Chat");
      setChatMessages([]);
    }
  }, [selectThread, currentThreadId]);

  const handleSendMessage = useCallback(async (message: string) => {
    return sendChatMessage(message, chatSettings);
  }, [sendChatMessage, chatSettings]);

  const handlePersistentChatMessage = useCallback(async (message: string) => {
    try {
      await sendChatMessage(message, chatSettings);
    } catch (error) {
      console.error('Error sending message from persistent chat:', error);
    }
  }, [sendChatMessage, chatSettings]);

  // Global chat message handler
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.persistentChatSendMessage = handlePersistentChatMessage;
      return () => {
        delete window.persistentChatSendMessage;
      };
    }
  }, [handlePersistentChatMessage]);

  // Auth handlers
  const handleAuthSuccess = useCallback(() => {
    console.log('✅ Authentication success');
    setAuthModalOpen(false);
    // User type will be checked by the useEffect
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      console.log('🚪 Logout initiated');
      
      // Reset all state
      setUserType(null);
      setUserTypeLoading(false);
      userTypeChecked.current = false;
      setActiveTab("chat");
      setCurrentThreadId(undefined);
      setThreadTitle("New Chat");
      setSelectedProjectId(null);
      setSelectedProjectName("");
      setSelectedProject(null);
      setChatMessages([]);
      
      console.log('✅ State reset complete');
    } catch (error) {
      console.error('Error during logout:', error);
    }
  }, []);

  const handleSuperAdminLogout = useCallback(async () => {
    try {
      await apiService.logout();
      handleLogout();
    } catch (error) {
      console.error('Super admin logout error:', error);
      handleLogout();
    }
  }, [handleLogout]);

  // Settings handlers
  const handleOpenSettings = useCallback(() => {
    setSettingsModalOpen(true);
  }, []);

  const handleSaveSettings = useCallback((settings: ChatSettings) => {
    saveSettings(settings);
    setSettingsModalOpen(false);
  }, [saveSettings]);

  // Admin handlers
  const handleExitAdmin = useCallback(() => {
    setActiveTab("chat");
  }, []);

  // Project handlers
  const handleSelectProject = useCallback((projectId: string, projectName: string) => {
    console.log('🎯 Project selected:', { projectId, projectName });
    
    if (!projectId || !projectName) {
      setSelectedProjectId(null);
      setSelectedProjectName("");
      setSelectedProject(null);
      setChatMessages([]);
      return;
    }
    
    setSelectedProjectId(projectId);
    setSelectedProjectName(projectName);
    setSelectedProject({ id: projectId, name: projectName });
    setChatMessages([]);
    setActiveTab("chat");
  }, []);

  const handleBackToWorkspace = useCallback(() => {
    console.log('🔄 Returning to workspace');
    setSelectedProjectId(null);
    setSelectedProjectName("");
    setSelectedProject(null);
    setChatMessages([]);
  }, []);

  const handleProjectFileUpload = useCallback(async (files: FileList) => {
    if (!selectedProjectId) return;
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        await apiService.uploadFile({
          project_id: selectedProjectId,
          filename: file.name,
          file_size: file.size,
          content_type: file.type,
        });
      } catch (error) {
        console.error(`Error uploading ${file.name}:`, error);
      }
    }
  }, [selectedProjectId]);

  // ✅ LOADING STATE - Simplified
  if (authLoading || (isAuthenticated && userTypeLoading)) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100vh',
        backgroundColor: '#f9fafb'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: '40px',
            height: '40px',
            border: '3px solid #e5e7eb',
            borderTopColor: '#5F249F',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            margin: '0 auto 16px'
          }} />
          <p style={{ color: '#6b7280', fontSize: '14px' }}>
            Loading...
          </p>
        </div>
        <style jsx>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  // ✅ SUPER ADMIN ROUTE - Only show after user type is determined
  if (isAuthenticated && userType === 'super_admin') {
    console.log('✅ Rendering SuperAdminView');
    return (
      <ErrorBoundary>
        <SuperAdminView onLogout={handleSuperAdminLogout} />
      </ErrorBoundary>
    );
  }

  // ✅ REGULAR INTERFACE
  if (!isMounted) return null;

  return (
    <ErrorBoundary>
      <div style={{ 
        display: "flex", 
        height: "100vh", 
        backgroundColor: "#f9fafb",
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      }}>
        <Sidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={setSidebarCollapsed}
          onNewChat={handleNewChat}
          chatMessages={memoizedChatMessages}
          onOpenSettings={handleOpenSettings}
          projectId={selectedProjectId || "default"}
          onChatHistoryLoaded={(threads) => console.log('Chat history loaded:', threads.length)}
          onActiveThreadChanged={handleThreadSelect}
          onSendMessageToPersistentChat={handlePersistentChatMessage}
        />

        <div style={{ 
          flex: 1, 
          display: "flex", 
          flexDirection: "column",
          marginLeft: sidebarCollapsed ? "60px" : "280px",
          transition: "margin-left 0.3s ease"
        }}>
          <Header
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            isBackendConnected={isBackendConnected}
            connectionError={connectionError}
            isAuthenticated={isAuthenticated}
            isAdmin={isAdmin}
            onAuthModalOpen={() => setAuthModalOpen(true)}
            onLogout={handleLogout}
          />

          <div style={{ flex: 1, overflow: "hidden" }}>
            {activeTab === "chat" && (
              <ChatView
                chatMessages={chatMessages.length > 0 ? chatMessages : convertMessages(activeMessages)}
                isLoading={isChatLoading || chatLoading}
                isAuthenticated={isAuthenticated}
                isBackendConnected={isBackendConnected}
                chatSettings={chatSettings}
                onSendMessage={handleSendMessage}
                onOpenSettings={handleOpenSettings}
                selectedProject={selectedProject}
                onSelectProject={handleSelectProject}
              />
            )}

            {activeTab === "workspace" && (
              selectedProjectId ? (
                <ProjectFilesView
                  projectId={selectedProjectId}
                  projectName={selectedProjectName}
                  onBack={handleBackToWorkspace}
                  onFileUpload={handleProjectFileUpload}
                />
              ) : (
                <WorkspaceView
                  onSelectProject={handleSelectProject}
                />
              )
            )}

            {activeTab === "admin" && (
              <AdminView onExitAdmin={handleExitAdmin} />
            )}
          </div>
        </div>

        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
        />

        <SettingsModal
          isOpen={settingsModalOpen}
          onClose={() => setSettingsModalOpen(false)}
          currentSettings={chatSettings}
          onSave={handleSaveSettings}
        />
      </div>
    </ErrorBoundary>
  );
}