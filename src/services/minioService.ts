// src/services/minioService.ts
class MinIOService {
  /**
   * Create a bucket for an organization when it's created
   * Now uses Next.js API route to avoid CORS issues
   */
  async createOrganizationBucket(clientId: string): Promise<boolean> {
    try {
      const response = await fetch('/api/minio/create-bucket', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clientId }),
      });

      const data = await response.json();
      
      if (data.success) {
        console.log(`✅ Bucket created/exists for organization: ${data.bucketName}`);
        return true;
      }

      console.error(`Failed to create bucket: ${data.error}`);
      return false;
    } catch (error) {
      console.error('Error creating organization bucket:', error);
      return false;
    }
  }

  /**
   * ✅ NEW: Create folder with custom name (project name)
   */
  async createProjectFolderWithName(
    clientId: string, 
    folderName: string
  ): Promise<boolean> {
    try {
      const response = await fetch('/api/minio/create-folder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          clientId, 
          folderName // Use folder name instead of projectId
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        console.log(`✅ Folder created: ${data.folderPath}`);
        return true;
      }

      console.error(`Failed to create folder: ${data.error}`);
      return false;
    } catch (error) {
      console.error('Error creating project folder:', error);
      return false;
    }
  }

  /**
   * Create a folder structure for a project within the organization bucket
   * Legacy method - kept for backward compatibility
   */
  async createProjectFolder(clientId: string, projectId: string): Promise<boolean> {
    return this.createProjectFolderWithName(clientId, projectId);
  }

  /**
   * ✅ ENHANCED: Upload file with ORIGINAL filename (no timestamps)
   */
  async uploadFileWithOriginalName(
    clientId: string, 
    folderName: string, 
    file: File,
    onProgress?: (progress: number) => void
  ): Promise<{ success: boolean; objectName?: string; error?: string }> {
    try {
      console.log('📤 Uploading file with original name:', file.name);
      console.log('📁 To folder:', folderName);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('clientId', clientId);
      formData.append('folderName', folderName);
      formData.append('preserveFilename', 'true'); // ✅ Flag to preserve filename

      const xhr = new XMLHttpRequest();

      // Progress tracking
      if (onProgress) {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const percentComplete = (e.loaded / e.total) * 100;
            onProgress(percentComplete);
          }
        });
      }

      // Create upload promise
      const uploadPromise = new Promise<any>((resolve, reject) => {
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const response = JSON.parse(xhr.responseText);
              resolve(response);
            } catch (error) {
              reject(new Error('Invalid response from server'));
            }
          } else {
            reject(new Error(`Upload failed: ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error('Network error during upload'));
        xhr.ontimeout = () => reject(new Error('Upload timeout'));

        xhr.open('POST', '/api/minio/upload');
        xhr.timeout = 300000; // 5 minutes
        xhr.send(formData);
      });

      const result = await uploadPromise;

      if (result.success) {
        console.log('✅ Upload successful:', result.objectName);
        return {
          success: true,
          objectName: result.objectName
        };
      } else {
        throw new Error(result.error || 'Upload failed');
      }

    } catch (error: any) {
      console.error('❌ Upload error:', error);
      return {
        success: false,
        error: error.message || 'Upload failed'
      };
    }
  }

  /**
   * Upload a file to MinIO for a specific project
   * Legacy method - uses timestamps
   */
  async uploadFile(
    clientId: string, 
    projectId: string, 
    file: File,
    onProgress?: (progress: number) => void
  ): Promise<{ success: boolean; objectName?: string; error?: string }> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('clientId', clientId);
      formData.append('projectId', projectId);
      formData.append('preserveFilename', 'false'); // Use timestamp

      // For progress tracking, we'll simulate it since fetch doesn't support upload progress
      if (onProgress) {
        onProgress(30); // Start
      }

      const response = await fetch('/api/minio/upload', {
        method: 'POST',
        body: formData,
      });

      if (onProgress) {
        onProgress(70); // Almost done
      }

      const data = await response.json();

      if (onProgress) {
        onProgress(100); // Complete
      }

      if (data.success) {
        console.log(`✅ File uploaded: ${data.objectName}`);
        return { success: true, objectName: data.objectName };
      } else {
        return { success: false, error: data.error };
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      return { success: false, error: String(error) };
    }
  }

  /**
   * Get a presigned URL for temporary file access
   * Uses API route to avoid exposing MinIO credentials
   */
  async getPresignedUrl(clientId: string, objectName: string): Promise<string | null> {
    try {
      const response = await fetch('/api/minio/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clientId, objectName }),
      });

      const data = await response.json();
      
      if (data.success && data.url) {
        return data.url;
      }

      console.error('Failed to get presigned URL:', data.error);
      return null;
    } catch (error) {
      console.error('Error getting presigned URL:', error);
      return null;
    }
  }

  /**
   * Get a direct URL for file access
   * Note: This only works if the bucket is public
   * ✅ FIXED: Use correct port 9000 for API access
   */
  getFileUrl(clientId: string, objectName: string): string {
    const bucketName = this.sanitizeBucketName(clientId);
    const minioEndpoint = process.env.NEXT_PUBLIC_MINIO_ENDPOINT || 'localhost:9000';
    return `http://${minioEndpoint}/${bucketName}/${objectName}`;
  }

  /**
   * Delete a file from MinIO
   * Uses API route for server-side deletion
   */
  async deleteFile(clientId: string, objectName: string): Promise<boolean> {
    try {
      const response = await fetch('/api/minio/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clientId, objectName }),
      });

      const data = await response.json();
      
      if (data.success) {
        console.log(`✅ File deleted: ${objectName}`);
        return true;
      }

      console.error(`Failed to delete file: ${data.error}`);
      return false;
    } catch (error) {
      console.error('Error deleting file:', error);
      return false;
    }
  }

  /**
   * Check if a bucket exists
   * Uses API route for server-side check
   */
  async bucketExists(clientId: string): Promise<boolean> {
    try {
      const response = await fetch('/api/minio/bucket-exists', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clientId }),
      });

      const data = await response.json();
      return data.exists === true;
    } catch (error) {
      console.error('Error checking bucket existence:', error);
      return false;
    }
  }

  /**
   * List files in a folder
   */
  async listFiles(clientId: string, folderName: string): Promise<any[]> {
    try {
      const response = await fetch('/api/minio/list', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ clientId, folderName }),
      });

      const data = await response.json();
      return data.success ? data.files : [];
    } catch (error) {
      console.error('Error listing files:', error);
      return [];
    }
  }

  /**
   * Test MinIO connection
   * Uses API route to test backend connection
   */
  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch('/api/minio/upload', {
        method: 'GET',
      });

      const data = await response.json();
      
      return {
        success: data.success,
        message: data.message || data.error || 'Unknown status'
      };
    } catch (error) {
      return {
        success: false,
        message: `Connection test failed: ${error}`
      };
    }
  }

  // Helper methods
  private sanitizeBucketName(name: string): string {
    // MinIO bucket naming rules: lowercase, alphanumeric, hyphens
    return name.toLowerCase().replace(/[^a-z0-9-]/g, '-').substring(0, 63);
  }
}

export const minioService = new MinIOService();