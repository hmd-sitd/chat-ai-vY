// src/app/api/minio/upload/route.ts
// ✅ ENHANCED: Preserves original filename without timestamps

import { NextRequest, NextResponse } from 'next/server';
import * as Minio from 'minio';

const minioClient = new Minio.Client({
  endPoint: 'localhost',
  port: 9000,
  useSSL: false,
  accessKey: process.env.NEXT_PUBLIC_MINIO_ROOT_USER || 'minioadmin',
  secretKey: process.env.NEXT_PUBLIC_MINIO_ROOT_PASSWORD || 'minioadmin',
});

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const clientId = formData.get('clientId') as string;
    const folderName = formData.get('folderName') as string;
    const projectId = formData.get('projectId') as string;
    const preserveFilename = formData.get('preserveFilename') === 'true';
    
    // Support both folderName (new) and projectId (legacy)
    const finalFolderName = folderName || projectId;
    
    if (!file || !clientId || !finalFolderName) {
      return NextResponse.json(
        { success: false, error: 'File, Client ID, and Folder Name (or Project ID) are required' },
        { status: 400 }
      );
    }

    console.log('📤 Upload Request:');
    console.log('  Client:', clientId);
    console.log('  Folder:', finalFolderName);
    console.log('  Original File:', file.name);
    console.log('  Preserve Filename:', preserveFilename);

    // Sanitize bucket name
    const bucketName = clientId
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 63);
    
    // ✅ PRESERVE ORIGINAL FILENAME - only minimal sanitization
    let finalFilename: string;
    
    if (preserveFilename) {
      // Only replace truly problematic characters, keep the rest
      finalFilename = file.name
        .replace(/[<>:"|?*\\/]/g, '_')  // Replace filesystem-problematic chars
        .replace(/\s+/g, '_');           // Replace spaces with underscore
    } else {
      // Legacy behavior with timestamp
      const timestamp = Date.now();
      finalFilename = `${timestamp}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    }
    
    // ✅ SIMPLE PATH: folderName/filename (NO random numbers)
    const objectName = `${finalFolderName}/${finalFilename}`;
    
    console.log('📁 Final Path:', `${bucketName}/${objectName}`);
    
    try {
      // Check/create bucket
      const bucketExists = await minioClient.bucketExists(bucketName);
      if (!bucketExists) {
        console.log(`🪣 Creating bucket: ${bucketName}`);
        await minioClient.makeBucket(bucketName, 'us-east-1');
      }
      
      // Convert file to buffer
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      
      // Upload to MinIO
      await minioClient.putObject(
        bucketName,
        objectName,
        buffer,
        buffer.length,
        {
          'Content-Type': file.type || 'application/octet-stream',
          'Original-Filename': file.name, // Store original name as metadata
        }
      );
      
      console.log(`✅ Upload successful: ${objectName}`);
      
      return NextResponse.json({
        success: true,
        message: 'File uploaded successfully',
        objectName,
        bucketName,
        originalFilename: file.name,
        size: buffer.length
      });
      
    } catch (minioError: any) {
      console.error('❌ MinIO Error:', minioError);
      
      if (minioError.code === 'ECONNREFUSED') {
        return NextResponse.json(
          { success: false, error: 'Cannot connect to MinIO on port 9000. Ensure MinIO is running.' },
          { status: 503 }
        );
      }
      
      return NextResponse.json(
        { success: false, error: minioError.message || 'Upload failed' },
        { status: 500 }
      );
    }
  } catch (error: any) {
    console.error('❌ Upload error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to process upload' },
      { status: 500 }
    );
  }
}

// GET endpoint to test MinIO connection
export async function GET(request: NextRequest) {
  try {
    const buckets = await minioClient.listBuckets();
    return NextResponse.json({
      success: true,
      message: 'MinIO connection successful',
      bucketsCount: buckets.length,
      endpoint: 'localhost:9000',
      buckets: buckets.map(b => b.name)
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message,
      endpoint: 'localhost:9000',
      hint: 'Ensure MinIO is running on port 9000'
    }, { status: 500 });
  }
}