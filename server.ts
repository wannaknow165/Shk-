import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SEED_GALLERY_WORKS } from './src/gallery/seedWorks';
import { GalleryWork } from './src/gallery/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.resolve(__dirname, '.gallery-store.json');

function loadWorksStore(): GalleryWork[] {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not read gallery store, falling back to seeded exhibition:', err);
  }
  return [...SEED_GALLERY_WORKS];
}

function saveWorksStore(works: GalleryWork[]): void {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(works, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist gallery store:', err);
  }
}

function sanitizeWorkInput(input: unknown): GalleryWork | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const topic = typeof obj.topic === 'string' ? obj.topic.trim() : '';
  const type = obj.type;
  const validTypes = ['image', 'video', 'document', 'model3d', 'audio'];

  if (!title || !topic || typeof type !== 'string' || !validTypes.includes(type)) {
    return null;
  }

  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `work-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    topic,
    type: type as GalleryWork['type'],
    description: typeof obj.description === 'string' ? obj.description.trim() : '',
    previewUrl: typeof obj.previewUrl === 'string' && obj.previewUrl.trim() ? obj.previewUrl.trim() : undefined,
    driveFileId: typeof obj.driveFileId === 'string' && obj.driveFileId.trim() ? obj.driveFileId.trim() : undefined,
    driveWebViewLink: typeof obj.driveWebViewLink === 'string' && obj.driveWebViewLink.trim() ? obj.driveWebViewLink.trim() : undefined,
    driveFolderId: typeof obj.driveFolderId === 'string' && obj.driveFolderId.trim() ? obj.driveFolderId.trim() : undefined,
    mimeType: typeof obj.mimeType === 'string' && obj.mimeType.trim() ? obj.mimeType.trim() : 'application/octet-stream',
    sizeLabel: typeof obj.sizeLabel === 'string' && obj.sizeLabel.trim() ? obj.sizeLabel.trim() : 'קובץ ענן',
    author: typeof obj.author === 'string' && obj.author.trim() ? obj.author.trim() : 'Google Drive',
    createdAt: typeof obj.createdAt === 'string' && obj.createdAt.trim() ? obj.createdAt.trim() : new Date().toISOString(),
    aspectRatio: typeof obj.aspectRatio === 'number' && obj.aspectRatio > 0.2 && obj.aspectRatio < 4 ? obj.aspectRatio : 1.0,
    source: obj.source === 'drive' ? 'drive' : 'curated',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  let galleryWorks: GalleryWork[] = loadWorksStore();

  // Public no-code gallery endpoint — anyone can enter and explore
  app.get('/api/gallery', (_req, res) => {
    res.json({ works: galleryWorks });
  });

  // Publish single or synced batch of Drive works into the public 3D gallery
  app.post('/api/gallery', (req, res) => {
    const payload = Array.isArray(req.body?.works) ? req.body.works : [req.body];
    const incoming: GalleryWork[] = [];

    for (const raw of payload) {
      const sanitized = sanitizeWorkInput(raw);
      if (sanitized) incoming.push(sanitized);
    }

    if (incoming.length === 0) {
      return res.status(400).json({ error: 'Invalid gallery work payload' });
    }

    const updated = [...galleryWorks];
    for (const item of incoming) {
      const existingIdx = updated.findIndex(
        (w) => w.id === item.id || (item.driveFileId && w.driveFileId === item.driveFileId)
      );
      if (existingIdx >= 0) {
        updated[existingIdx] = { ...updated[existingIdx], ...item };
      } else {
        updated.unshift(item);
      }
    }

    galleryWorks = updated;
    saveWorksStore(galleryWorks);
    return res.status(201).json({ works: galleryWorks, addedCount: incoming.length });
  });

  app.delete('/api/gallery/:id', (req, res) => {
    const id = req.params.id;
    const before = galleryWorks.length;
    galleryWorks = galleryWorks.filter((w) => w.id !== id);
    if (galleryWorks.length === before) {
      return res.status(404).json({ error: 'Work not found' });
    }
    saveWorksStore(galleryWorks);
    return res.json({ works: galleryWorks });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Grokbots 3D Gallery running on http://0.0.0.0:${port}`);
  });
}

startServer();
