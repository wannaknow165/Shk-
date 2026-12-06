import {
  GalleryWork,
  SpatialLayoutMode,
  SpatialPosition,
  TOPIC_ACCENT_PALETTE,
  TopicAnchor,
  WorkType,
} from './types';

export interface GalleryFilterState {
  topic: string; // 'ALL' or topic name
  type: WorkType | 'ALL';
  searchQuery: string;
}

/**
 * Classifies a Google Drive MIME type and filename into one of the 5 gallery work types.
 */
export function classifyDriveMimeType(mimeType: string, fileName: string): WorkType {
  const mime = (mimeType || '').toLowerCase();
  const ext = (fileName.split('.').pop() || '').toLowerCase();

  if (
    ext === 'glb' ||
    ext === 'gltf' ||
    ext === 'obj' ||
    ext === 'stl' ||
    ext === 'fbx' ||
    ext === 'step' ||
    ext === 'dwg' ||
    mime.includes('model/') ||
    mime.includes('sla')
  ) {
    return 'model3d';
  }

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'].includes(ext)) {
    return 'image';
  }

  if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'avi'].includes(ext)) {
    return 'video';
  }

  if (mime.startsWith('audio/') || ['mp3', 'wav', 'ogg', 'flac', 'aac', 'm4a'].includes(ext)) {
    return 'audio';
  }

  return 'document';
}

/**
 * Extracts a Google Drive Folder ID from a URL or raw ID string.
 * Returns null if the input is empty or invalid.
 */
export function extractDriveFolderId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (urlMatch?.[1]) return urlMatch[1];

  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idParamMatch?.[1]) return idParamMatch[1];

  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function formatFileSize(bytes?: number | string): string {
  const num = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!num || Number.isNaN(num) || num <= 0) return 'קובץ ענן';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function getDistinctTopics(works: GalleryWork[]): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const w of works) {
    const t = w.topic.trim() || 'כללי';
    if (!seen.has(t)) {
      seen.add(t);
      list.push(t);
    }
  }
  return list;
}

export function filterWorks(works: GalleryWork[], filter: GalleryFilterState): GalleryWork[] {
  const query = filter.searchQuery.trim().toLowerCase();
  return works.filter((item) => {
    if (filter.topic !== 'ALL' && item.topic !== filter.topic) return false;
    if (filter.type !== 'ALL' && item.type !== filter.type) return false;
    if (query) {
      const haystack = `${item.title} ${item.topic} ${item.description} ${item.author}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function computeTopicAnchors(works: GalleryWork[]): TopicAnchor[] {
  const topics = getDistinctTopics(works);
  if (topics.length === 0) return [];

  const counts = new Map<string, number>();
  for (const w of works) {
    counts.set(w.topic, (counts.get(w.topic) || 0) + 1);
  }

  const wingRadius = Math.max(13.5, 11.5 + topics.length * 1.15);
  const angleOffset = topics.length === 1 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / topics.length;

  return topics.map((topic, idx) => {
    const angle = (idx / topics.length) * Math.PI * 2 + angleOffset;
    return {
      topic,
      x: Math.cos(angle) * wingRadius,
      y: 4.5,
      z: Math.sin(angle) * wingRadius,
      count: counts.get(topic) || 0,
      accentHex: TOPIC_ACCENT_PALETTE[idx % TOPIC_ACCENT_PALETTE.length],
    };
  });
}

/**
 * Computes deterministic, non-overlapping 3D spatial coordinates for all gallery items
 * arranged by Topic (constellation), Spiral Helix, or File Type Rings.
 */
export function computeSpatialPositions(
  works: GalleryWork[],
  mode: SpatialLayoutMode
): Map<string, SpatialPosition> {
  const positions = new Map<string, SpatialPosition>();
  if (works.length === 0) return positions;

  const topics = getDistinctTopics(works);
  const anchors = computeTopicAnchors(works);
  const anchorMap = new Map(anchors.map((a) => [a.topic, a]));

  if (mode === 'constellation') {
    const grouped = new Map<string, GalleryWork[]>();
    for (const w of works) {
      const list = grouped.get(w.topic) || [];
      list.push(w);
      grouped.set(w.topic, list);
    }

    for (const [topic, group] of grouped.entries()) {
      const anchor = anchorMap.get(topic) || { x: 0, y: 4.5, z: 0 };
      const topicAngle = Math.atan2(anchor.z, anchor.x);
      const localRadius = Math.max(3.6, Math.min(6.4, 2.8 + group.length * 0.65));

      group.forEach((work, i) => {
        const count = group.length;
        const spreadAngle =
          count === 1 ? topicAngle : topicAngle + ((i / (count - 1)) - 0.5) * Math.min(Math.PI * 1.15, count * 0.42);
        const tier = i % 2;
        const y = 3.2 + tier * 2.25 + Math.sin(i * 1.7) * 0.45;
        const radialOffset = localRadius + (i % 3 === 0 ? 0.9 : 0);

        const x = anchor.x + Math.cos(spreadAngle) * radialOffset;
        const z = anchor.z + Math.sin(spreadAngle) * radialOffset;

        // Face outward from origin slightly tilted toward viewer path
        const rotationY = Math.atan2(-x, -z);

        positions.set(work.id, {
          id: work.id,
          x,
          y,
          z,
          rotationY,
          floatPhase: i * 1.37 + topics.indexOf(topic) * 0.9,
          floatAmplitude: 0.16 + (i % 3) * 0.04,
          topicCenter: { x: anchor.x, y: anchor.y, z: anchor.z },
        });
      });
    }
    return positions;
  }

  if (mode === 'helix') {
    const sorted = [...works].sort((a, b) => a.topic.localeCompare(b.topic) || a.type.localeCompare(b.type));
    const total = sorted.length;
    sorted.forEach((work, idx) => {
      const progress = total === 1 ? 0.5 : idx / (total - 1);
      const theta = idx * 0.85;
      const radius = 10.5 + (idx % 2) * 2.6;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;
      const y = 2.6 + progress * Math.min(11, Math.max(5.5, total * 0.85));
      const rotationY = Math.atan2(-x, -z);
      const anchor = anchorMap.get(work.topic) || { x, y, z };

      positions.set(work.id, {
        id: work.id,
        x,
        y,
        z,
        rotationY,
        floatPhase: idx * 0.8,
        floatAmplitude: 0.14,
        topicCenter: { x: anchor.x, y: anchor.y, z: anchor.z },
      });
    });
    return positions;
  }

  // mode === 'typeRings'
  const typeOrder: WorkType[] = ['image', 'model3d', 'video', 'document', 'audio'];
  const byType = new Map<WorkType, GalleryWork[]>();
  for (const t of typeOrder) byType.set(t, []);
  for (const w of works) {
    const list = byType.get(w.type) || [];
    list.push(w);
    byType.set(w.type, list);
  }

  let ringIdx = 0;
  for (const t of typeOrder) {
    const group = byType.get(t) || [];
    if (group.length === 0) continue;

    const ringRadius = 9.2 + ringIdx * 4.2;
    const baseHeight = 2.8 + ringIdx * 1.15;

    group.forEach((work, i) => {
      const angle = (i / Math.max(group.length, 1)) * Math.PI * 2 + ringIdx * 0.45;
      const x = Math.cos(angle) * ringRadius;
      const z = Math.sin(angle) * ringRadius;
      const y = baseHeight + (i % 2) * 1.1;
      const rotationY = Math.atan2(-x, -z);
      const anchor = anchorMap.get(work.topic) || { x, y, z };

      positions.set(work.id, {
        id: work.id,
        x,
        y,
        z,
        rotationY,
        floatPhase: i * 1.1 + ringIdx * 0.7,
        floatAmplitude: 0.15,
        topicCenter: { x: anchor.x, y: anchor.y, z: anchor.z },
      });
    });

    ringIdx += 1;
  }

  return positions;
}
