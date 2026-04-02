import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULTS } from '../config/defaults';

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

/**
 * Abstracted file storage service.
 * Currently uses local filesystem. Can be swapped to S3/GCS by implementing the same interface.
 */
export const fileStorage = {
  /**
   * Save a file buffer to storage.
   * Returns the relative path from the uploads root.
   */
  async save(
    tenantId: string,
    employeeId: string,
    documentType: string,
    originalName: string,
    buffer: Buffer
  ): Promise<{ filePath: string; fileSize: number }> {
    const ext = path.extname(originalName).toLowerCase();
    if (!DEFAULTS.ALLOWED_FILE_EXTENSIONS.includes(ext as any)) {
      throw new Error(`File extension ${ext} is not allowed`);
    }
    if (buffer.length > DEFAULTS.MAX_FILE_SIZE) {
      throw new Error(`File size exceeds maximum of ${DEFAULTS.MAX_FILE_SIZE / 1024 / 1024}MB`);
    }

    const dir = path.join(UPLOADS_DIR, tenantId, employeeId, documentType);
    await fs.promises.mkdir(dir, { recursive: true });

    const filename = `${uuidv4()}${ext}`;
    const fullPath = path.join(dir, filename);
    await fs.promises.writeFile(fullPath, buffer);

    const relativePath = path.relative(UPLOADS_DIR, fullPath);
    return { filePath: relativePath, fileSize: buffer.length };
  },

  /** Get the absolute path for a stored file */
  getAbsolutePath(relativePath: string): string {
    return path.join(UPLOADS_DIR, relativePath);
  },

  /** Check if a file exists */
  async exists(relativePath: string): Promise<boolean> {
    try {
      await fs.promises.access(path.join(UPLOADS_DIR, relativePath));
      return true;
    } catch {
      return false;
    }
  },

  /** Delete a file */
  async delete(relativePath: string): Promise<void> {
    const fullPath = path.join(UPLOADS_DIR, relativePath);
    try {
      await fs.promises.unlink(fullPath);
    } catch {
      // Ignore if file doesn't exist
    }
  },

  /** Get a read stream for a file */
  getStream(relativePath: string): fs.ReadStream {
    return fs.createReadStream(path.join(UPLOADS_DIR, relativePath));
  },
};
