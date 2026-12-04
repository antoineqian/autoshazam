/**
 * Where a set's downloaded files are: the library is shared between computers
 * but each computer keeps the files it fetched, so a set can be spread out.
 */
export type ComputerDownloads = {
  /** Null for downloads recorded before the computer was tracked. */
  name: string | null;
  count: number;
  lastAt: Date;
};

export type SourceDownloads = {
  total: number;
  /** Folder name under the download directory, from the latest download. */
  folder: string | null;
  lastAt: Date;
  /** Most recently used first. */
  computers: ComputerDownloads[];
};

export type DownloadRow = {
  sourceId: number | null;
  computer: string | null;
  localPath: string;
  createdAt: Date;
};

/** "downloads/My Set/A - B.flac" -> "My Set", on either path separator. */
export function folderOf(localPath: string): string | null {
  const parts = localPath.split(/[\\/]/).filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : null;
}

export function summariseDownloads(
  rows: DownloadRow[]
): Record<number, SourceDownloads> {
  const bySource: Record<number, SourceDownloads> = {};

  for (const row of rows) {
    if (row.sourceId === null) continue;

    const summary = (bySource[row.sourceId] ??= {
      total: 0,
      folder: null,
      lastAt: row.createdAt,
      computers: [],
    });

    summary.total += 1;
    if (row.createdAt >= summary.lastAt || summary.folder === null) {
      summary.folder = folderOf(row.localPath) ?? summary.folder;
    }
    if (row.createdAt > summary.lastAt) summary.lastAt = row.createdAt;

    const computer = summary.computers.find((c) => c.name === row.computer);
    if (computer) {
      computer.count += 1;
      if (row.createdAt > computer.lastAt) computer.lastAt = row.createdAt;
    } else {
      summary.computers.push({
        name: row.computer,
        count: 1,
        lastAt: row.createdAt,
      });
    }
  }

  for (const summary of Object.values(bySource)) {
    summary.computers.sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
  }

  return bySource;
}
