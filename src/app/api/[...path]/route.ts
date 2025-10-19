// src/app/api/[...path]/route.ts - FIXED for Next.js 15
import { NextRequest, NextResponse } from 'next/server'

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8002'

// ✅ FIXED: In Next.js 15, params are now async
async function handler(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    // ✅ Await the params
    const { path } = await context.params
    const pathStr = path.join('/')
    const url = `${BACKEND_URL}/${pathStr}`
    
    console.log(`🔄 Proxying ${request.method} request to: ${url}`)

    let body: ArrayBuffer | FormData | string | undefined = undefined
    
    if (request.method !== 'GET') {
      const contentType = request.headers.get('content-type') || ''
      
      if (contentType.includes('multipart/form-data')) {
        body = await request.formData()
      } else if (contentType.includes('application/json')) {
        body = await request.text()
      } else {
        body = await request.arrayBuffer()
      }
    }

    const forwardHeaders: Record<string, string> = {}
    request.headers.forEach((value, key) => {
      if (!key.toLowerCase().startsWith('host')) {
        forwardHeaders[key] = value
      }
    })

    const response = await fetch(url, {
      method: request.method,
      headers: forwardHeaders,
      body: body,
    })

    const data = await response.text()
    
    return new NextResponse(data, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/json',
      },
    })
  } catch (error: any) {
    console.error('❌ Proxy error:', error)
    return NextResponse.json(
      { error: error.message || 'Proxy request failed' },
      { status: 500 }
    )
  }
}

// Export all HTTP methods
export const GET = handler
export const POST = handler
export const PUT = handler
export const DELETE = handler
export const PATCH = handler