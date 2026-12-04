import { test } from 'node:test';
import assert from 'node:assert/strict';
import { folderOf, summariseDownloads } from './download-summary';

const at = (day: number) => new Date(Date.UTC(2026, 10, day));

test('folderOf takes the parent folder on either separator', () => {
  assert.equal(folderOf('downloads/My Set/A - B.flac'), 'My Set');
  assert.equal(folderOf('C:\\music\\My Set\\A - B.flac'), 'My Set');
  assert.equal(folderOf('A - B.flac'), null);
  assert.equal(folderOf(''), null);
});

test('summariseDownloads groups by source and computer', () => {
  const summary = summariseDownloads([
    { sourceId: 1, computer: 'Studio', localPath: 'downloads/Old Name/a.mp3', createdAt: at(1) },
    { sourceId: 1, computer: 'Laptop', localPath: 'downloads/New Name/b.mp3', createdAt: at(3) },
    { sourceId: 1, computer: 'Studio', localPath: 'downloads/Old Name/c.mp3', createdAt: at(2) },
    { sourceId: 1, computer: null, localPath: 'downloads/Old Name/d.mp3', createdAt: at(0) },
    { sourceId: 2, computer: 'Studio', localPath: 'downloads/Other/e.mp3', createdAt: at(5) },
    { sourceId: null, computer: 'Studio', localPath: 'downloads/x/f.mp3', createdAt: at(6) },
  ]);

  assert.deepEqual(Object.keys(summary).sort(), ['1', '2']);
  assert.equal(summary[1].total, 4);
  assert.equal(summary[1].folder, 'New Name');
  assert.deepEqual(summary[1].lastAt, at(3));
  assert.deepEqual(
    summary[1].computers.map((c) => [c.name, c.count]),
    [['Laptop', 1], ['Studio', 2], [null, 1]]
  );
  assert.equal(summary[2].folder, 'Other');
});
