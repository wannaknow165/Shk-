import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyDriveMimeType,
  computeSpatialPositions,
  computeTopicAnchors,
  extractDriveFolderId,
  filterWorks,
  formatFileSize,
  getDistinctTopics,
} from './layout';
import { GalleryWork } from './types';

const SAMPLE_WORKS: GalleryWork[] = [
  {
    id: 'w1',
    title: 'Sentinel Bust',
    topic: 'רובוטיקה ומכניקה',
    type: 'image',
    description: 'Sculpture study',
    mimeType: 'image/jpeg',
    sizeLabel: '2.4 MB',
    author: 'Studio',
    createdAt: '2026-12-01',
    source: 'curated',
  },
  {
    id: 'w2',
    title: 'Chassis Blueprint',
    topic: 'רובוטיקה ומכניקה',
    type: 'model3d',
    description: 'Arm CAD blueprint',
    mimeType: 'model/gltf-binary',
    sizeLabel: '4.1 MB',
    author: 'Studio',
    createdAt: '2026-12-02',
    source: 'curated',
  },
  {
    id: 'w3',
    title: 'Pavilion Spec',
    topic: 'אדריכלות ומרחב',
    type: 'document',
    description: 'Architectural PDF',
    mimeType: 'application/pdf',
    sizeLabel: '1.2 MB',
    author: 'Client A',
    createdAt: '2026-12-03',
    source: 'drive',
  },
  {
    id: 'w4',
    title: 'Drone Flight Reel',
    topic: 'אדריכלות ומרחב',
    type: 'video',
    description: 'Motion test',
    mimeType: 'video/mp4',
    sizeLabel: '14.0 MB',
    author: 'Client A',
    createdAt: '2026-12-04',
    source: 'drive',
  },
];

test('classifyDriveMimeType maps MIME types and file extensions accurately', () => {
  assert.equal(classifyDriveMimeType('image/png', 'render.png'), 'image');
  assert.equal(classifyDriveMimeType('video/mp4', 'reel.mp4'), 'video');
  assert.equal(classifyDriveMimeType('audio/mpeg', 'theme.mp3'), 'audio');
  assert.equal(classifyDriveMimeType('application/pdf', 'spec.pdf'), 'document');
  assert.equal(classifyDriveMimeType('application/octet-stream', 'robot.glb'), 'model3d');
  assert.equal(classifyDriveMimeType('application/vnd.google-apps.document', 'Brief'), 'document');
});

test('extractDriveFolderId parses Drive URLs and raw IDs safely', () => {
  assert.equal(
    extractDriveFolderId('https://drive.google.com/drive/folders/1AbCDefGhIjkLmNoPqRsTuVwXyZ?usp=sharing'),
    '1AbCDefGhIjkLmNoPqRsTuVwXyZ'
  );
  assert.equal(
    extractDriveFolderId('https://drive.google.com/open?id=1AbCDefGhIjkLmNoPqRsTuVwXyZ'),
    '1AbCDefGhIjkLmNoPqRsTuVwXyZ'
  );
  assert.equal(extractDriveFolderId('1AbCDefGhIjkLmNoPqRsTuVwXyZ'), '1AbCDefGhIjkLmNoPqRsTuVwXyZ');
  assert.equal(extractDriveFolderId(''), null);
  assert.equal(extractDriveFolderId('invalid short'), null);
});

test('filterWorks filters by topic, type, and search query', () => {
  assert.equal(filterWorks(SAMPLE_WORKS, { topic: 'ALL', type: 'ALL', searchQuery: '' }).length, 4);
  assert.equal(
    filterWorks(SAMPLE_WORKS, { topic: 'רובוטיקה ומכניקה', type: 'ALL', searchQuery: '' }).length,
    2
  );
  assert.equal(filterWorks(SAMPLE_WORKS, { topic: 'ALL', type: 'video', searchQuery: '' }).length, 1);
  assert.equal(
    filterWorks(SAMPLE_WORKS, { topic: 'ALL', type: 'ALL', searchQuery: 'blueprint' }).length,
    1
  );
  assert.equal(
    filterWorks(SAMPLE_WORKS, { topic: 'רובוטיקה ומכניקה', type: 'video', searchQuery: '' }).length,
    0
  );
});

test('computeTopicAnchors and computeSpatialPositions produce valid non-colliding 3D positions', () => {
  const topics = getDistinctTopics(SAMPLE_WORKS);
  assert.deepEqual(topics, ['רובוטיקה ומכניקה', 'אדריכלות ומרחב']);

  const anchors = computeTopicAnchors(SAMPLE_WORKS);
  assert.equal(anchors.length, 2);

  for (const mode of ['constellation', 'helix', 'typeRings'] as const) {
    const map = computeSpatialPositions(SAMPLE_WORKS, mode);
    assert.equal(map.size, SAMPLE_WORKS.length);
    const coords = Array.from(map.values());
    for (const c of coords) {
      assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z));
      assert.ok(c.y > 1.5);
    }
    // Verify distinct positions (no two works stacked on exact same coordinate)
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const dist = Math.hypot(coords[i].x - coords[j].x, coords[i].y - coords[j].y, coords[i].z - coords[j].z);
        assert.ok(dist > 1.0, `Items ${coords[i].id} and ${coords[j].id} too close in ${mode}: ${dist}`);
      }
    }
  }
});

test('formatFileSize formats bytes cleanly', () => {
  assert.equal(formatFileSize(0), 'קובץ ענן');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(5 * 1024 * 1024), '5.0 MB');
});
