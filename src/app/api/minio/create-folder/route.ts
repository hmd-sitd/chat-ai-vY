// src/app/api/minio/create-folder/route.ts
// ✅ ENHANCED: Create folder with custom name (project name)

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
    const { clientId, folderName, projectId } = await request.json();
    
    if (!clientId || (!folderName && !projectId)) {
      return NextResponse.json(
        { success: false, error: 'Client ID and Folder Name (or Project ID) are required' },
        { status: 400 }
      );
    }

    // Use folderName if provided, otherwise fall back to projectId
    const finalFolderName = folderName || projectId;

    console.log('📁 Creating folder:');
    console.log('  Client ID:', clientId);
    console.log('  Folder Name:', finalFolderName);

    // Sanitize bucket name
    const bucketName = clientId
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 63);

    // Sanitize folder name (keep it readable)
    const safeFolderName = finalFolderName
      .replace(/[^a-zA-Z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    // Folder path with trailing slash
    const folderPath = `${safeFolderName}/`;
    
    console.log('📂 Creating folder path:', `${bucketName}/${folderPath}`);

    try {
      // Ensure bucket exists
      const bucketExists = await minioClient.bucketExists(bucketName);
      if (!bucketExists) {
        console.log(`🪣 Creating bucket: ${bucketName}`);
        await minioClient.makeBucket(bucketName, 'us-east-1');
      }

      // Create folder by uploading an empty object with trailing slash
      const emptyBuffer = Buffer.from('');
      await minioClient.putObject(
        bucketName,
        folderPath,
        emptyBuffer,
        0,
        {
          'Content-Type': 'application/x-directory',
        }
      );

      console.log(`✅ Folder created: ${folderPath}`);

      return NextResponse.json({
        success: true,
        message: 'Folder created successfully',
        bucketName,
        folderPath,
        folderName: safeFolderName
      });

    } catch (minioError: any) {
      console.error('❌ MinIO error:', minioError);
      
      if (minioError.code === 'ECONNREFUSED') {
        return NextResponse.json(
          { success: false, error: 'Cannot connect to MinIO on port 9000' },
          { status: 503 }
        );
      }

      return NextResponse.json(
        { success: false, error: minioError.message || 'Failed to create folder' },
        { status: 500 }
      );
    }

  } catch (error: any) {
    console.error('❌ Error creating folder:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create folder' },
      { status: 500 }
    );
  }
}