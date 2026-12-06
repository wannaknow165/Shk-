import { classifyDriveMimeType, formatFileSize } from '../gallery/layout';
import { GalleryWork } from '../gallery/types';

export const DEFAULT_PROJECT_FOLDER_NAME = 'Grokbots Gallery - Client Project';

interface DriveFileRaw {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  webViewLink?: string;
  webContentLink?: string;
  thumbnailLink?: string;
  createdTime?: string;
  description?: string;
  parents?: string[];
}

export interface DriveFolderInfo {
  id: string;
  name: string;
  webViewLink?: string;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive API error (${res.status}): ${errText || res.statusText}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function getFolderInfo(accessToken: string, folderId: string): Promise<DriveFolderInfo> {
  return driveFetch<DriveFolderInfo>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,webViewLink,mimeType`,
    accessToken
  );
}

/**
 * Finds or creates the dedicated project root folder in Google Drive.
 * Only this folder and its topic/client subfolders are ever accessed by the gallery.
 */
export async function ensureProjectFolder(
  accessToken: string,
  folderName: string = DEFAULT_PROJECT_FOLDER_NAME
): Promise<DriveFolderInfo> {
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escapeDriveQueryValue(
    folderName
  )}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,webViewLink)',
    pageSize: '5',
    orderBy: 'createdTime desc',
  });

  const existing = await driveFetch<{ files: DriveFolderInfo[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );

  if (existing.files && existing.files.length > 0) {
    return existing.files[0];
  }

  return driveFetch<DriveFolderInfo>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
}

/**
 * Finds or creates a topic/client subfolder inside the dedicated project folder.
 */
export async function ensureSubfolder(
  accessToken: string,
  parentFolderId: string,
  subfolderName: string
): Promise<DriveFolderInfo> {
  const cleanName = subfolderName.trim() || 'כללי';
  const q = `'${escapeDriveQueryValue(
    parentFolderId
  )}' in parents and mimeType = 'application/vnd.google-apps.folder' and name = '${escapeDriveQueryValue(
    cleanName
  )}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,webViewLink)',
    pageSize: '5',
  });

  const existing = await driveFetch<{ files: DriveFolderInfo[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );

  if (existing.files && existing.files.length > 0) {
    return existing.files[0];
  }

  return driveFetch<DriveFolderInfo>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentFolderId],
      }),
    }
  );
}

function normalizeDrivePreviewUrl(file: DriveFileRaw): string | undefined {
  if (file.thumbnailLink) {
    // Request higher resolution thumbnail from Google Drive CDN
    return file.thumbnailLink.replace(/=s\d+$/, '=s1200');
  }
  if (file.mimeType.startsWith('image/')) {
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w1200`;
  }
  return undefined;
}

function mapDriveFileToWork(file: DriveFileRaw, topicName: string, folderId: string): GalleryWork {
  const type = classifyDriveMimeType(file.mimeType, file.name);
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
  return {
    id: `drive-${file.id}`,
    title: cleanTitle || file.name,
    topic: topicName,
    type,
    description:
      file.description?.trim() ||
      `עבודה שסונכרנה ישירות מתיקיית הפרויקט ב-Google Drive (${topicName}).`,
    previewUrl: normalizeDrivePreviewUrl(file),
    driveFileId: file.id,
    driveWebViewLink: file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
    driveFolderId: folderId,
    mimeType: file.mimeType,
    sizeLabel: formatFileSize(file.size),
    author: 'Google Drive',
    createdAt: file.createdTime || new Date().toISOString(),
    aspectRatio: type === 'image' ? 1.15 : type === 'document' ? 0.78 : 1.25,
    source: 'drive',
  };
}

/**
 * Lists files ONLY inside the specified root project folder and its direct topic/client subfolders.
 * Personal files outside that folder are never queried or returned.
 */
export async function listProjectFolderWorks(
  accessToken: string,
  rootFolderId: string
): Promise<{ works: GalleryWork[]; subfolders: DriveFolderInfo[] }> {
  const folderQuery = `'${escapeDriveQueryValue(
    rootFolderId
  )}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const subfoldersRes = await driveFetch<{ files: DriveFolderInfo[] }>(
    `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({
      q: folderQuery,
      fields: 'files(id,name,webViewLink)',
      pageSize: '50',
      orderBy: 'name',
    }).toString()}`,
    accessToken
  );

  const subfolders = subfoldersRes.files || [];
  const parentNameMap = new Map<string, string>();
  parentNameMap.set(rootFolderId, 'תיקיית הפרויקט');
  for (const sf of subfolders) {
    parentNameMap.set(sf.id, sf.name);
  }

  const allFolderIds = [rootFolderId, ...subfolders.map((sf) => sf.id)];
  const works: GalleryWork[] = [];

  for (const folderId of allFolderIds) {
    const fileQuery = `'${escapeDriveQueryValue(
      folderId
    )}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;

    const filesRes = await driveFetch<{ files: DriveFileRaw[] }>(
      `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({
        q: fileQuery,
        fields: 'files(id,name,mimeType,size,webViewLink,webContentLink,thumbnailLink,createdTime,description,parents)',
        pageSize: '100',
        orderBy: 'createdTime desc',
      }).toString()}`,
      accessToken
    );

    const topicName = parentNameMap.get(folderId) || 'תיקיית הפרויקט';
    for (const file of filesRes.files || []) {
      works.push(mapDriveFileToWork(file, topicName, folderId));
    }
  }

  return { works, subfolders };
}

/**
 * Uploads a local file directly from the gallery dashboard into the chosen Topic/Client subfolder
 * inside the dedicated Google Drive project folder.
 */
export async function uploadFileToProjectFolder(
  accessToken: string,
  file: File,
  rootFolderId: string,
  topicName: string,
  makePublicForVisitors: boolean,
  customTitle?: string,
  description?: string
): Promise<GalleryWork> {
  const targetFolder = await ensureSubfolder(accessToken, rootFolderId, topicName);

  const metadata = {
    name: customTitle?.trim() ? `${customTitle.trim()}${getExtensionSuffix(file.name)}` : file.name,
    parents: [targetFolder.id],
    description: description?.trim() || undefined,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const uploaded = await driveFetch<DriveFileRaw>(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,webContentLink,thumbnailLink,createdTime,description,parents',
    accessToken,
    {
      method: 'POST',
      body: form,
    }
  );

  if (makePublicForVisitors) {
    await driveFetch<unknown>(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      }
    ).catch((err) => {
      console.warn('Could not set anyone-reader permission on uploaded file:', err);
    });
  }

  return mapDriveFileToWork(uploaded, targetFolder.name, targetFolder.id);
}

function getExtensionSuffix(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.slice(dot) : '';
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveFetch<void>(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
