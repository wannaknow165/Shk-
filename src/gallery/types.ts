export type WorkType = 'image' | 'video' | 'document' | 'model3d' | 'audio';

export type SpatialLayoutMode = 'constellation' | 'helix' | 'typeRings';

export interface GalleryWork {
  id: string;
  title: string;
  topic: string;
  type: WorkType;
  description: string;
  previewUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  driveFolderId?: string;
  mimeType: string;
  sizeLabel: string;
  author: string;
  createdAt: string;
  aspectRatio?: number; // width / height
  source: 'curated' | 'drive';
}

export interface SpatialPosition {
  id: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  floatPhase: number;
  floatAmplitude: number;
  topicCenter: { x: number; y: number; z: number };
}

export interface TopicAnchor {
  topic: string;
  x: number;
  y: number;
  z: number;
  count: number;
  accentHex: string;
}

export const WORK_TYPE_META: Record<
  WorkType,
  { label: string; shortLabel: string; accentHex: string; accentNumber: number }
> = {
  image: {
    label: 'תמונות ועיצוב',
    shortLabel: 'תמונה',
    accentHex: '#E5A93C',
    accentNumber: 0xe5a93c,
  },
  model3d: {
    label: 'תלת-ממד ושרטוטים',
    shortLabel: '3D / CAD',
    accentHex: '#38BDF8',
    accentNumber: 0x38bdf8,
  },
  video: {
    label: 'וידאו ואנימציה',
    shortLabel: 'וידאו',
    accentHex: '#F97316',
    accentNumber: 0xf97316,
  },
  document: {
    label: 'מסמכים ומפרטים',
    shortLabel: 'מסמך',
    accentHex: '#E2E8F0',
    accentNumber: 0xe2e8f0,
  },
  audio: {
    label: 'סאונד ופסקול',
    shortLabel: 'אודיו',
    accentHex: '#A78BFA',
    accentNumber: 0xa78bfa,
  },
};

export const TOPIC_ACCENT_PALETTE = [
  '#E5A93C',
  '#38BDF8',
  '#F97316',
  '#34D399',
  '#A78BFA',
  '#F472B6',
];
