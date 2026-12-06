import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  extractFilesFromZip,
  inferMimeTypeFromFileName,
  isZipFile,
  resolveZipEntryTopic,
  shouldIncludeZipEntry,
} from './zipUtils';

test('isZipFile detects .zip extensions and zip MIME types', () => {
  assert.equal(isZipFile({ name: 'videos.zip', type: '' }), true);
  assert.equal(isZipFile({ name: 'archive.ZIP', type: 'application/zip' }), true);
  assert.equal(isZipFile({ name: 'clip.mp4', type: 'video/mp4' }), false);
});

test('inferMimeTypeFromFileName infers video, image, audio, 3D, and document types', () => {
  assert.equal(inferMimeTypeFromFileName('promo.mp4'), 'video/mp4');
  assert.equal(inferMimeTypeFromFileName('drone.MOV'), 'video/quicktime');
  assert.equal(inferMimeTypeFromFileName('render.webm'), 'video/webm');
  assert.equal(inferMimeTypeFromFileName('robot.glb'), 'model/gltf-binary');
  assert.equal(inferMimeTypeFromFileName('brief.pdf'), 'application/pdf');
});

test('shouldIncludeZipEntry filters __MACOSX, directories, and hidden OS files', () => {
  assert.equal(shouldIncludeZipEntry('folder/', true), false);
  assert.equal(shouldIncludeZipEntry('__MACOSX/._video.mp4', false), false);
  assert.equal(shouldIncludeZipEntry('videos/.DS_Store', false), false);
  assert.equal(shouldIncludeZipEntry('videos/._hero.mp4', false), false);
  assert.equal(shouldIncludeZipEntry('videos/hero.mp4', false), true);
  assert.equal(shouldIncludeZipEntry('clip01.mov', false), true);
});

test('resolveZipEntryTopic uses nested folder name when available', () => {
  assert.equal(resolveZipEntryTopic('ClientA/clip1.mp4', 'כללי'), 'ClientA');
  assert.equal(resolveZipEntryTopic('clip1.mp4', 'וידאו לקוח'), 'וידאו לקוח');
});

test('extractFilesFromZip extracts video files cleanly and skips macOS junk', async () => {
  const zip = new JSZip();
  zip.file('__MACOSX/._clip1.mp4', 'junk');
  zip.file('ClientVideos/intro.mp4', new Uint8Array([0, 1, 2, 3]));
  zip.file('teaser.mov', new Uint8Array([4, 5, 6, 7]));

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const items = await extractFilesFromZip(buffer, 'תיקיית לקוח', true);

  assert.equal(items.length, 2);
  assert.equal(items[0].file.name, 'intro.mp4');
  assert.equal(items[0].file.type, 'video/mp4');
  assert.equal(items[0].suggestedTopic, 'ClientVideos');

  assert.equal(items[1].file.name, 'teaser.mov');
  assert.equal(items[1].file.type, 'video/quicktime');
  assert.equal(items[1].suggestedTopic, 'תיקיית לקוח');
});
