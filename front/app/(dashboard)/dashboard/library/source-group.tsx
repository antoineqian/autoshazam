'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  ChevronRight,
  CloudDownload,
  Download,
  FileAudio,
  FolderOpen,
  Laptop,
  ListMusic,
  Link2,
  HelpCircle,
  Heart,
  Pencil,
  Trash2,
} from 'lucide-react';
import { TrackRow } from './track-row';
import { formatRunDate } from '@/lib/tracks/library-model';
import type { SourceGroup as SourceGroupModel } from '@/lib/tracks/library-model';
import type { TrackWithSource } from '@/lib/db/schema';
import type { Candidate } from '@/lib/soulseek/types';
import type { ItemWithJob } from '@/lib/soulseek/use-soulseek-jobs';
import type { SourceDownloads } from '@/lib/soulseek/download-summary';
import { openDownloadFolder } from '@/lib/soulseek/client';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const KIND_ICON = {
  file: FileAudio,
  manual: ListMusic,
  url: Link2,
  unknown: HelpCircle,
} as const;

const UNKNOWN_COMPUTER = 'Unknown computer';

function computersLabel(summary: SourceDownloads): string {
  if (summary.computers.length === 1) {
    return summary.computers[0].name ?? UNKNOWN_COMPUTER;
  }
  return `${summary.computers.length} computers`;
}

/** Which computers hold this set's downloaded files, and how many each. */
function DownloadedOn({
  summary,
  thisComputer,
}: {
  summary: SourceDownloads;
  thisComputer?: string;
}) {
  const label = computersLabel(summary);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={`Downloaded on ${label}`}
          className="inline-flex max-w-44 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Laptop aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="text-xs text-gray-500">
          {summary.total} downloaded file{summary.total === 1 ? '' : 's'}
          {summary.folder && (
            <span className="block truncate font-normal">
              Folder: {summary.folder}
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <ul className="space-y-1 px-2 py-1.5 text-sm">
          {summary.computers.map((computer) => (
            <li key={computer.name ?? ''} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-gray-900">
                {computer.name ?? UNKNOWN_COMPUTER}
                {computer.name && computer.name === thisComputer && (
                  <span className="ml-1 text-xs text-green-700">
                    (this computer)
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-gray-500">
                {computer.count} · {formatRunDate(computer.lastAt)}
              </span>
            </li>
          ))}
        </ul>
        {summary.computers.some((c) => c.name === null) && (
          <p className="px-2 pb-1.5 text-xs text-gray-500">
            {UNKNOWN_COMPUTER}: downloaded before computers were recorded.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Soulseek controls for the rows, absent when the backend has no account. */
export type RowDownloads = {
  itemFor: (track: {
    title: string;
    subtitle: string;
  }) => ItemWithJob | undefined;
  start: (track: TrackWithSource, sourceLabel: string) => void;
  choose: (item: ItemWithJob, candidate: Candidate) => void;
  skip: (item: ItemWithJob) => void;
  /** restart starts a fresh job when the backend no longer has the old one. */
  retry: (item: ItemWithJob, restart: () => void) => void;
};

export function SourceGroup({
  group,
  expanded,
  onToggle,
  onDeleteTrack,
  onToggleDownloaded,
  onToggleFavorited,
  favoritePending,
  onDeleteSource,
  onRenameSource,
  onExport,
  sourceLabelsFor,
  downloads,
  missingCount = 0,
  onDownloadMissing,
  favoriteMissingCount = 0,
  onDownloadFavorited,
  downloadSummary,
  thisComputer,
  canOpenFolder = false,
}: {
  group: SourceGroupModel;
  expanded: boolean;
  onToggle: () => void;
  sourceLabelsFor: (track: { title: string; subtitle: string }) => string[];
  onDeleteTrack: (id: number) => void;
  onToggleDownloaded: (id: number, downloaded: boolean) => void;
  onToggleFavorited: (id: number, favorited: boolean) => void;
  favoritePending: boolean;
  onDeleteSource: (id: number) => void;
  onRenameSource: (id: number, label: string) => void;
  onExport: (group: SourceGroupModel) => void;
  downloads?: RowDownloads;
  missingCount?: number;
  onDownloadMissing?: () => void;
  favoriteMissingCount?: number;
  onDownloadFavorited?: () => void;
  downloadSummary?: SourceDownloads;
  thisComputer?: string;
  canOpenFolder?: boolean;
}) {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(group.label);

  const Icon = KIND_ICON[group.kind as keyof typeof KIND_ICON] ?? HelpCircle;
  const date = formatRunDate(group.createdAt);

  const openFolder = async () => {
    if (!downloadSummary?.folder) return;
    try {
      await openDownloadFolder(downloadSummary.folder);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      const elsewhere = downloadSummary.computers
        .map((c) => c.name)
        .filter((name): name is string => !!name && name !== thisComputer);
      toast.error(
        elsewhere.length > 0
          ? `${message}. Downloaded on ${elsewhere.join(', ')}.`
          : message
      );
    }
  };

  const submitRename = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== group.label && group.sourceId !== null) {
      onRenameSource(group.sourceId, trimmed);
    }
    setRenaming(false);
  };

  return (
    <section className="rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-col gap-1.5 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <ChevronRight
              className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${
                expanded ? 'rotate-90' : ''
              }`}
            />
            <Icon className="h-4 w-4 shrink-0 text-gray-500" />

            {renaming ? (
              <input
                autoFocus
                // Renaming almost always means replacing the name, not appending
                // to it - especially for the generated "Unknown source" labels.
                onFocus={(e) => e.target.select()}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={submitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitRename();
                  if (e.key === 'Escape') {
                    setDraft(group.label);
                    setRenaming(false);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="min-w-0 flex-1 rounded border border-orange-400 px-1.5 py-0.5 text-sm"
              />
            ) : (
              <span
                title={group.label}
                className="truncate text-sm font-medium text-gray-900"
              >
                {group.label}
              </span>
            )}
          </button>

          <span className="shrink-0 text-xs text-gray-500">
            {date}
            {date && ' · '}
            {group.tracks.length} track{group.tracks.length === 1 ? '' : 's'}
            {group.intervalMinutes ? ` · every ${group.intervalMinutes} min` : ''}
          </span>
        </div>

        {/* Indented to line up with the title, past the chevron and icon. */}
        <div className="flex flex-wrap items-center gap-1 pl-12">
          {onDownloadMissing && missingCount > 0 && (
            <button
              type="button"
              onClick={onDownloadMissing}
              title="Download every missing track of this source from Soulseek"
              className="inline-flex items-center gap-1.5 rounded-md border border-orange-300 bg-white px-2 py-1 text-xs font-medium text-orange-700 hover:bg-orange-50"
            >
              <CloudDownload className="h-4 w-4" />
              Download missing ({missingCount})
            </button>
          )}

          {onDownloadFavorited && missingCount > 0 && (
            <button
              type="button"
              onClick={onDownloadFavorited}
              disabled={favoritePending || favoriteMissingCount === 0}
              title="Download every missing favourited track of this source from Soulseek"
              className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-white px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Heart aria-hidden="true" className="h-4 w-4" />
              Download all favourited ({favoriteMissingCount})
            </button>
          )}

          {downloadSummary && (
            <DownloadedOn summary={downloadSummary} thisComputer={thisComputer} />
          )}

          {canOpenFolder && downloadSummary?.folder && (
            <button
              type="button"
              onClick={openFolder}
              title={`Open the download folder${
                thisComputer ? ` on ${thisComputer}` : ''
              }`}
              className="rounded p-1.5 text-gray-500 hover:bg-gray-100"
            >
              <FolderOpen className="h-4 w-4" />
              <span className="sr-only">Open download folder of {group.label}</span>
            </button>
          )}

          {group.sourceId !== null && (
            <button
              type="button"
              onClick={() => {
                setDraft(group.label);
                setRenaming(true);
              }}
              title="Rename this source"
              className="rounded p-1.5 text-gray-500 hover:bg-gray-100"
            >
              <Pencil className="h-4 w-4" />
              <span className="sr-only">Rename {group.label}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onExport(group)}
            title="Export this tracklist"
            className="rounded p-1.5 text-gray-500 hover:bg-gray-100"
          >
            <Download className="h-4 w-4" />
            <span className="sr-only">Export {group.label}</span>
          </button>

          {group.sourceId !== null && (
            <button
              type="button"
              onClick={() => onDeleteSource(group.sourceId!)}
              title="Delete this source and its tracks"
              className="rounded p-1.5 text-gray-500 hover:bg-red-100 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" />
              <span className="sr-only">Delete {group.label}</span>
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <ul className="border-t border-gray-100 p-1.5">
          {group.tracks.map((track) => {
            const item = downloads?.itemFor(track);
            return (
              <TrackRow
                key={track.id}
                track={track}
                sourceLabels={sourceLabelsFor(track)}
                onDelete={onDeleteTrack}
                onToggleDownloaded={onToggleDownloaded}
                onToggleFavorited={onToggleFavorited}
                favoritePending={favoritePending}
                deleteTitle="Remove from this source"
                downloadState={item}
                onDownload={
                  downloads ? () => downloads.start(track, group.label) : undefined
                }
                onChoose={
                  downloads && item
                    ? (candidate) => downloads.choose(item, candidate)
                    : undefined
                }
                onSkip={downloads && item ? () => downloads.skip(item) : undefined}
                onRetry={
                  downloads && item
                    ? () =>
                        downloads.retry(item, () =>
                          downloads.start(track, group.label)
                        )
                    : undefined
                }
              />
            );
          })}
        </ul>
      )}
    </section>
  );
}
