import { useReadOnly } from '../offline/device';
import { lazy, Suspense, type ReactNode } from 'react';
import { Icon } from '../icons';
import { statsUrl } from '../url';
import { SkeletonGrid } from './States';

const VirtualStatistics = lazy(() => import('./VirtualStatistics'));

export function StatisticsPage({ virtual, store, navigate, children }: {
  virtual: boolean;
  store?: string;
  navigate: (url: string) => void;
  children: ReactNode;
}) {
  const readOnly = useReadOnly();
  return (
    <div className="statistics">
      <div className="page-head">
        <div>
          <h1 id="st-h" tabIndex={-1}>Statistics</h1>
          <p className="sub">{virtual ? 'Your virtual collection at a glance' : readOnly ? 'Your saved collection at a glance' : 'Your collection at a glance · updated live'}</p>
        </div>
        <div className="segmented stats-switch" role="group" aria-label="Statistics collection">
          <button type="button" aria-pressed={!virtual} onClick={() => virtual && navigate('/stats')}>
            <Icon name="library" className="icon-sm" /> Physical collection
          </button>
          <button type="button" aria-pressed={virtual} onClick={() => !virtual && navigate(statsUrl())}>
            <Icon name="monitor" className="icon-sm" /> Virtual collection
          </button>
        </div>
      </div>
      {virtual ? (
        <Suspense fallback={<SkeletonGrid label="Loading virtual statistics" count={4} />}>
          <VirtualStatistics key={store ?? ''} store={store} navigate={navigate} />
        </Suspense>
      ) : children}
    </div>
  );
}
