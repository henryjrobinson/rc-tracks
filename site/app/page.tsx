import { loadTracks } from '@/lib/tracks';
import { LookSetting } from './look-setting';
import { TrackBrowser } from './track-browser';

export default async function Home() {
  const tracks = await loadTracks();
  const usable = tracks.filter((t) => !t.fetchError);
  return (
    <>
      <div className="top"><a className="home-link" href="https://camberbot.com/">Camberbot</a><LookSetting /></div>
      <main className="page">
      <header className="header">
        <h1>RC track finder</h1>
        <p className="sub">
          {usable.length.toLocaleString('en-US')} RC tracks worldwide. Track details come from the public track pages on{' '}
          <a href="https://live.liverc.com/" target="_blank" rel="noreferrer">LiveRC</a>.
        </p>
      </header>

      <TrackBrowser tracks={usable} />

      <footer>
        Updated every week.
        Track listings, addresses, and contact info belong to their respective owners. Geocoding via{' '}
        <a href="https://nominatim.openstreetmap.org/" target="_blank" rel="noreferrer">Nominatim / OpenStreetMap</a>.
      </footer>
      </main>
    </>
  );
}
