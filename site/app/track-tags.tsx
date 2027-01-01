import type { ReactNode } from 'react';
import type { Surface } from '../../scraper/src/types';
import { RACING_LABELS, surfaceLabel } from '@/lib/labels';
import type { SiteTrack } from '@/lib/tracks';

const SurfaceTag = ({ surface }: { surface: Surface }) => <span className={`tag tag-${surface}`}>{surfaceLabel(surface)}</span>;

/** What is known of the whole venue, and under it one line for each of its tracks. `children` are tags that come first. */
export function TrackTags({ track: { layouts = [], indoor, scales = [] }, children }: { track: SiteTrack; children?: ReactNode }) {
  const lines = layouts.filter(({ racing }) => racing);
  const loose = layouts.filter(({ racing }) => !racing);
  const isPlaceTold = lines.some((line) => line.indoor !== undefined);
  return (
    <>
      <div className="tags">
        {children}
        {loose.map(({ surface }) => surface && <SurfaceTag key={surface} surface={surface} />)}
        {indoor && !isPlaceTold && <span className="tag">Indoor</span>}
        {scales.filter((scale) => !lines.some((line) => line.scales?.includes(scale))).map((scale) => <span key={scale} className="tag">{scale}</span>)}
      </div>
      {lines.length > 0 && (
        <ul className="layouts" aria-label="Tracks here">
          {lines.map((line, i) => (
            <li key={i}>
              <span className="layout-name">{RACING_LABELS[line.racing!]}</span>
              <span className="layout-tags">
                {line.surface && <SurfaceTag surface={line.surface} />}
                {line.indoor !== undefined && <span className="tag">{line.indoor ? 'Indoor' : 'Outdoor'}</span>}
                {line.scales?.map((scale) => <span key={scale} className="tag">{scale}</span>)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
