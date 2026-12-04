import {
  getDownloadSummariesForTeam,
  getTracksForTeam,
} from '@/lib/db/queries';
import { getDownloadPreferencesAction } from '@/lib/soulseek/actions';
import { LibraryView } from './library-view';

export default async function LibraryPage() {
  const [tracks, preferences, downloadSummaries] = await Promise.all([
    getTracksForTeam(),
    getDownloadPreferencesAction(),
    getDownloadSummariesForTeam(),
  ]);

  return (
    <section className="flex-1 p-4 lg:p-8">
      <h1 className="text-lg lg:text-2xl font-medium text-gray-900 mb-6">
        Library
      </h1>
      <LibraryView
        initialTracks={tracks}
        initialPreferences={preferences}
        downloadSummaries={downloadSummaries}
      />
    </section>
  );
}
