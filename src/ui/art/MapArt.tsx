import { lazy, Suspense } from 'react';
import { useStore } from '../store';
import { CityArt } from './City';
import { RidgeArt } from './Ridges';

// 3D drawing is a large library, so it loads only when it is used.
const RiverArt = lazy(() => import('./Rivers').then(m => ({ default: m.RiverArt })));
const PeopleArt = lazy(() => import('./People').then(m => ({ default: m.PeopleArt })));
export const MapArt = ({ onAdd }: { onAdd: () => void }) => { const kind = useStore().ui.art; return kind === 'rivers' ? <Suspense fallback={<p className="status">Opening</p>}><RiverArt /></Suspense> : kind === 'people' ? <Suspense fallback={<p className="status">Opening</p>}><PeopleArt /></Suspense> : kind === 'ridges' ? <RidgeArt /> : <CityArt onAdd={onAdd} />; };
