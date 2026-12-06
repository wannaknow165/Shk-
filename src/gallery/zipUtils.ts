import JSZip from 'jszip';

const EXTENSION_MIME_MAP: Record<string, string> = {
  // Video
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  // Image
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  // Audio
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  // 3D / CAD
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  obj: 'model/obj',
  stl: 'model/stl',
  fbx: 'application/octet-stream',
  // Documents
  pdf: 'application/pdf',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function isZipFile(file: { name: string; type?: string }): boolean {
  const lower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();
  return (
    lower.endsWith('.zip') ||
    mime === 'application/zip' ||
    mime === 'application/x-zip-compressed' ||
    mime === 'multipart/x-zip'
  );
}

export function inferMimeTypeFromFileName(fileName: string, fallbackType?: string): string {
  if (fallbackType && fallbackType !== 'application/octet-stream') {
    return fallbackType;
  }
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  return EXTENSION_MIME_MAP[ext] || fallbackType || 'application/octet-stream';
}

export function shouldIncludeZipEntry(entryPath: string, isDir: boolean): boolean {
  if (isDir) return false;
  const normalized = entryPath.replace(/\\/g, '/');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return false;
  if (parts.some((p) => p === '__MACOSX' || p.startsWith('.'))) return false;

  const baseName = parts[parts.length - 1];
  const lower = baseName.toLowerCase();
  if (lower === '.ds_store' || lower === 'thumbs.db' || lower.startsWith('._')) {
    return false;
  }
  return true;
}

export function resolveZipEntryTopic(entryPath: string, defaultTopic: string): string {
  const normalized = entryPath.replace(/\\/g, '/');
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length >= 2) {
    const folder = parts[parts.length - 2].trim();
    if (folder && folder !== '__MACOSX') {
      return folder;
    }
  }
  return defaultTopic;
}

export interface ExtractedZipItem {
  file: File;
  suggestedTopic: string;
}

export async function extractFilesFromZip(
  zipSource: Blob | ArrayBuffer | Uint8Array,
  defaultTopic: string,
  useSubfoldersAsTopics: boolean = true
): Promise<ExtractedZipItem[]> {
  const zip = await JSZip.loadAsync(zipSource);
  const extracted: ExtractedZipItem[] = [];

  const entries = Object.values(zip.files);
  for (const entry of entries) {
    if (!shouldIncludeZipEntry(entry.name, entry.dir)) continue;

    const blob = await entry.async('blob');
    const baseName = entry.name.replace(/\\/g, '/').split('/').pop() || entry.name;
    const mimeType = inferMimeTypeFromFileName(baseName, blob.type);
    const file = new File([blob], baseName, { type: mimeType });
    const suggestedTopic = useSubfoldersAsTopics
      ? resolveZipEntryTopic(entry.name, defaultTopic)
      : defaultTopic;

    extracted.push({ file, suggestedTopic });
  }

  return extracted;
}
