// src/app/api/webhook/task/route.ts - FIXED for Next.js 15
import { NextRequest, NextResponse } from 'next/server'

const BACKEND_URL = process.env.NEXT_PUBLIC_AGENTIC_RAG_URL || 'http://localhost:8002'

// POST endpoint to submit tasks
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    console.log('📤 Webhook task submission:', body)

    const response = await fetch(`${BACKEND_URL}/api/webhook/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('❌ Webhook backend error:', errorText)
      
      return NextResponse.json(
        { 
          success: false, 
          error: `Backend error: ${response.status}`,
          details: errorText 
        },
        { status: response.status }
      )
    }

    const result = await response.json()
    console.log('✅ Webhook task submitted:', result)

    return NextResponse.json(result)

  } catch (error: any) {
    console.error('❌ Webhook task error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || 'Failed to submit webhook task'
      },
      { status: 500 }
    )
  }
}

// GET endpoint (if needed for status checks without taskId param)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const taskId = searchParams.get('taskId')

    if (!taskId) {
      return NextResponse.json(
        { success: false, error: 'Task ID required as query parameter' },
        { status: 400 }
      )
    }

    const response = await fetch(`${BACKEND_URL}/api/webhook/task/${taskId}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      if (response.status === 404) {
        return NextResponse.json(
          { 
            success: false, 
            status: 'PENDING',
            message: 'Task not found or still processing'
          },
          { status: 404 }
        )
      }

      const errorText = await response.text()
      return NextResponse.json(
        { 
          success: false, 
          error: `Backend error: ${response.status}`,
          details: errorText 
        },
        { status: response.status }
      )
    }

    const result = await response.json()
    return NextResponse.json(result)

  } catch (error: any) {
    console.error('❌ Webhook task GET error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || 'Failed to get webhook task'
      },
      { status: 500 }
    )
  }
}