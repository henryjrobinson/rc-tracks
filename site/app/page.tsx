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
        Track listings, addresses, and contact info belong to their respective owners. Address search by{' '}
        <a href="https://nominatim.openstreetmap.org/" target="_blank" rel="noreferrer">Nominatim</a> and routes by{' '}
        <a href="https://project-osrm.org/" target="_blank" rel="noreferrer">OSRM</a>, with data from{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>.
        <nav aria-label="About this site">
          {/* Full addresses, because this page is also shown at rc-tracks.vercel.app. */}
          <a href="https://camberbot.com/about/#listing">Fix or remove a track</a>
          <a href="https://camberbot.com/about/">About</a>
          <a href="https://camberbot.com/privacy/">Privacy</a>
          <a href="https://camberbot.com/credits/">Credits</a>
        </nav>
      </footer>
      </main>
    </>
  );
}
