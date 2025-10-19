// src/app/api/webhook/chat/route.ts - ENHANCED WITH ROBUST POLLING
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '../../../../lib/supabase'

if (!process.env.NEXT_PUBLIC_AGENTIC_RAG_URL) {
  console.error('❌ NEXT_PUBLIC_AGENTIC_RAG_URL environment variable is not set!');
}

const BACKEND_URL = process.env.NEXT_PUBLIC_AGENTIC_RAG_URL || 'http://localhost:8002'
console.log('🌐 Using backend URL:', BACKEND_URL);

interface ChatRequest {
  input: {
    workflow_id: string
    client_id: string
    project_id: string
    session_id: string
    input_text: string
    top_k?: number
    limit?: number
  }
}

interface TaskInfo {
  step_name: string
  pipeline_key: string
  task_id: string
  queue: string
  status: string
}

interface ChatResponse {
  workflow_id: string
  tasks: TaskInfo[]
}

interface TaskResult {
  task_id: string
  result: {
    workflow_id: string
    action: string
    response: {
      message_id: string
      role: string
      content: string
    }
    version: string
    webhook_response: boolean
  }
}

// ✅ ENHANCED: More robust polling with better error recovery
async function pollTaskResult(taskId: string, maxAttempts: number = 90): Promise<TaskResult | null> {
  console.log(`🔄 Starting to poll task: ${taskId}`)
  console.log(`⏱️ Max attempts: ${maxAttempts} (up to ~3 minutes)`)
  
  let consecutiveErrors = 0;
  const maxConsecutiveErrors = 5;
  
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Adaptive polling: start fast, then slow down
    // First 10 attempts: 1s, then 2s, max 5s
    let pollInterval: number;
    if (attempt < 10) {
      pollInterval = 1000; // Fast initially
    } else if (attempt < 30) {
      pollInterval = 2000; // Medium
    } else {
      pollInterval = 3000; // Slow for long tasks
    }
    
    try {
      console.log(`📡 Poll attempt ${attempt + 1}/${maxAttempts} (waiting ${pollInterval}ms between polls)`)
      
      // ✅ Add timeout to prevent hanging
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout per request
      
      const response = await fetch(`${BACKEND_URL}/api/results/${taskId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal
      }).finally(() => clearTimeout(timeoutId));

      if (response.ok) {
        const result = await response.json()
        console.log(`📥 Task result received (attempt ${attempt + 1}):`, {
          hasResult: !!result?.result,
          hasContent: !!result?.result?.response?.content,
          action: result?.result?.action,
          version: result?.result?.version
        })

        // ✅ Extract content with multiple fallback paths
        let content = result?.result?.response?.content 
                   || result?.result?.content
                   || result?.response?.content
                   || result?.content;
        
        // Handle different content formats
        if (typeof content === 'string') {
          // Remove wrapping quotes if present
          content = content.trim();
          if (content.startsWith('"') && content.endsWith('"')) {
            content = content.slice(1, -1);
          }
          
          if (content.length > 0) {
            console.log('✅ Task completed with content:', content.substring(0, 100) + '...')
            console.log(`📊 Total attempts: ${attempt + 1}, Time: ~${Math.round((attempt * pollInterval) / 1000)}s`)
            
            // Reset error counter on success
            consecutiveErrors = 0;
            return result;
          }
        }
        
        // If we have result but no content yet
        console.log(`⏳ Attempt ${attempt + 1}: Result received but no content yet`)
        consecutiveErrors = 0; // Reset on successful connection
        
      } else if (response.status === 404) {
        console.log(`⏳ Attempt ${attempt + 1}: Task not ready (404)`)
        consecutiveErrors = 0; // 404 is expected, not an error
        
      } else {
        consecutiveErrors++;
        console.error(`❌ Attempt ${attempt + 1}: Error ${response.status} (consecutive errors: ${consecutiveErrors})`)
        
        if (consecutiveErrors >= maxConsecutiveErrors) {
          console.error('💥 Too many consecutive errors, giving up')
          break;
        }
      }
      
    } catch (error: any) {
      consecutiveErrors++;
      
      if (error.name === 'AbortError') {
        console.error(`⏰ Attempt ${attempt + 1}: Request timeout (10s)`)
      } else {
        console.error(`❌ Attempt ${attempt + 1}: Network error:`, error.message)
      }
      
      console.log(`📊 Consecutive errors: ${consecutiveErrors}/${maxConsecutiveErrors}`)
      
      if (consecutiveErrors >= maxConsecutiveErrors) {
        console.error('💥 Too many consecutive errors, giving up')
        break;
      }
    }

    // Wait before next poll (except on last attempt)
    if (attempt < maxAttempts - 1) {
      await new Promise(resolve => setTimeout(resolve, pollInterval))
    }
  }

  console.warn('⏰ Task polling timeout or failed:', taskId)
  console.log(`📊 Total polling time: ~${Math.round((maxAttempts * 2000) / 1000)}s`)
  return null
}

export async function GET(request: NextRequest) {
  return NextResponse.json({ 
    message: 'Chat webhook endpoint is active',
    backend_url: BACKEND_URL,
    status: 'ready'
  })
}

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    console.log('📨 Webhook: Received chat request')
    
    const body = await request.json()
    const { message, project_id, client_id, session_id, settings } = body

    console.log('🔍 Request params:', {
      message: message?.substring(0, 50) + '...',
      project_id,
      client_id,
      session_id,
      hasSettings: !!settings
    })

    // Validate required fields
    if (!message) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'Missing required field: message' 
        },
        { status: 400 }
      )
    }

    // Get auth info if available
    const authHeader = request.headers.get('authorization')
    let actualClientId = client_id || 'default_client'
    let actualProjectId = project_id || 'default'

    if (authHeader) {
      try {
        const token = authHeader.replace('Bearer ', '')
        const { data: { user }, error } = await supabase.auth.getUser(token)
        
        if (user && !error) {
          console.log('🔐 Authenticated user:', user.email)
          if (actualClientId === 'default_client') {
            actualClientId = user.id
          }
        }
      } catch (authError) {
        console.warn('⚠️ Could not extract user context:', authError)
      }
    }

    if (actualClientId === 'default_client' && client_id) {
      actualClientId = client_id
    }

    // ✅ CRITICAL: Preserve session_id from frontend
    let actualSessionId: string
    
    if (session_id && session_id.trim().length > 0) {
      actualSessionId = session_id
      console.log('♻️ Reusing stable session:', actualSessionId)
    } else {
      actualSessionId = `sess_${Date.now()}`
      console.warn('⚠️ No session_id provided, creating fallback:', actualSessionId)
    }

    // Prepare backend request
    const chatRequest: ChatRequest = {
      input: {
        workflow_id: `inference_${Date.now()}`,
        client_id: actualClientId,
        project_id: actualProjectId,
        session_id: actualSessionId,
        input_text: message,
        top_k: settings?.top_k || 5,
        limit: settings?.limit || 10
      }
    }

    console.log('📤 Sending to backend with session:', actualSessionId)
    console.log('🎯 Full request payload:', JSON.stringify(chatRequest, null, 2))

    // ✅ Add timeout for backend request
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000); // 15s timeout
    
    const response = await fetch(`${BACKEND_URL}/api/workflow/naive_rag_inference`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(chatRequest),
      signal: controller.signal
    }).finally(() => clearTimeout(timeoutId));

    if (!response.ok) {
      const errorText = await response.text()
      console.error('❌ Backend request failed:', response.status, errorText)
      return NextResponse.json(
        { 
          success: false, 
          error: `Backend request failed with status ${response.status}`,
          details: errorText
        },
        { status: response.status }
      )
    }

    const chatResponse: ChatResponse = await response.json()
    console.log('✅ Backend response received:', {
      workflow_id: chatResponse.workflow_id,
      task_count: chatResponse.tasks?.length || 0
    })
    
    // Log all tasks
    if (chatResponse.tasks) {
      console.log('📋 Tasks to execute:')
      chatResponse.tasks.forEach((task, i) => {
        console.log(`  ${i + 1}. ${task.step_name} (${task.task_id})`)
      })
    }

    // Find the save_llm_message task
    let finalTask = chatResponse.tasks.find(task => task.step_name === 'save_llm_message')
    
    if (!finalTask) {
      console.warn('⚠️ No save_llm_message task found, using last task')
      finalTask = chatResponse.tasks[chatResponse.tasks.length - 1]
    }

    if (!finalTask) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'No tasks found in backend response' 
        },
        { status: 500 }
      )
    }

    console.log('🎯 Monitoring task:', finalTask.task_id, '(', finalTask.step_name, ')')

    // ✅ Poll for task completion with enhanced error handling
    let result = await pollTaskResult(finalTask.task_id)

    // If we don't have a result after polling, return helpful message
    if (!result) {
      console.error('❌ Task polling failed or timed out')
      
      return NextResponse.json({
        success: false,
        error: 'Task processing timeout',
        message: "I'm still processing your request. This might take a bit longer than usual. Please try asking again in a moment.",
        task_id: finalTask.task_id,
        workflow_id: chatResponse.workflow_id,
        session_id: actualSessionId
      }, { status: 408 }) // Request Timeout
    }

    // Extract the content from the result
    let content = result?.result?.response?.content 
               || "I apologize, but I'm having trouble processing your request right now."
    
    // Clean up content
    if (typeof content === 'string') {
      content = content.trim();
      if (content.startsWith('"') && content.endsWith('"')) {
        content = content.slice(1, -1);
      }
    }

    const totalTime = Date.now() - startTime;
    console.log('✅ Request completed successfully')
    console.log('⏱️ Total time:', totalTime, 'ms')
    console.log('📝 Content length:', content.length)
    console.log('🔑 Session maintained:', actualSessionId)

    return NextResponse.json({
      success: true,
      message: content,
      task_id: finalTask.task_id,
      workflow_id: chatResponse.workflow_id,
      step_name: finalTask.step_name,
      session_id: actualSessionId,
      processing_time_ms: totalTime
    })

  } catch (error: any) {
    const totalTime = Date.now() - startTime;
    
    if (error.name === 'AbortError') {
      console.error('⏰ Backend request timeout after', totalTime, 'ms')
      return NextResponse.json(
        { 
          success: false, 
          error: 'Backend request timeout',
          details: 'The request took too long to process. Please try again.'
        },
        { status: 408 }
      )
    }
    
    console.error('❌ Webhook error after', totalTime, 'ms:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}