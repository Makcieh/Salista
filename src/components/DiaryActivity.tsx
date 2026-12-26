import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ChevronRight, Star } from 'lucide-react';
import type { WatchMemory } from '../types/media';

// Use the same local calendar labels as Library. Undated legacy completions
// belong in all-time totals only.
const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function activityMonths(memories: WatchMemory[]) {
  const months = new Map<number, WatchMemory[]>();
  const today = new Date();
  const current = today.getFullYear() * 12 + today.getMonth();
  let latest = -1;
  for (const memory of memories) {
    const [label, year] = memory.monthKey.split(' ');
    const month = names.indexOf(label);
    if (month < 0 || !/^\d{4}$/.test(year)) continue;
    const index = Number(year) * 12 + month;
    if (index > current) continue;
    latest = Math.max(latest, index);
    const entries = months.get(index) ?? [];
    entries.push(memory);
    months.set(index, entries);
  }
  if (latest < 0) return [];
  const end = current - latest < 6 ? current : latest;
  return Array.from({ length: 6 }, (_, i) => {
    const index = end - 5 + i;
    const entries = months.get(index) ?? [];
    const rated = entries.filter(entry => entry.rating > 0);
    const tenths = rated.reduce((sum, entry) => sum + Math.round(entry.rating * 10), 0);
    return {
      label: names[index % 12],
      key: names[index % 12] + ' ' + Math.floor(index / 12),
      total: entries.length,
      photos: entries.filter(entry => entry.photoUrl).length,
      average: rated.length ? (Math.round(tenths / rated.length) / 10).toFixed(1) : null,
    };
  });
}

export function DiaryActivity({ memories }: { memories: WatchMemory[] }) {
  const [selected, setSelected] = useState('');
  const months = activityMonths(memories);
  const month = months.find(item => item.key === selected) ?? [...months].reverse().find(item => item.total);
  if (!month) return (
    <section className="activity activity-empty">
      <Camera size={28} />
      <h2 className="ui-heading">Your monthly activity</h2>
      <p>Log a movie or finish a show to see your ratings, photos and monthly history here.</p>
      <Link className="ui-link" to="/add-movie">Log a movie <ChevronRight size={16} /></Link>
    </section>
  );

  const peak = Math.max(...months.map(item => item.total));
  return (
    <section className="activity" aria-label="Diary activity">
      <div className="activity-header">
        <h2 className="ui-heading">Diary activity</h2>
        {month.total ? (
          <Link className="ui-link" to={`/library?month=${encodeURIComponent(month.key)}`}
            aria-label={`View ${month.key} memories`}>{month.key} <ChevronRight size={16} /></Link>
        ) : <span>{month.key}</span>}
      </div>
      <div className="activity-summary" aria-live="polite" aria-atomic="true">
        <span><strong>{month.total}</strong> {month.total === 1 ? 'memory' : 'memories'}</span>
        <span><Camera size={15} /> {month.photos} {month.photos === 1 ? 'photo' : 'photos'}</span>
        {month.average && <span><Star size={14} fill="currentColor" />{month.average} avg.</span>}
      </div>
      <div className="activity-chart" role="group" aria-label="Memories by month">
        {months.map(item => (
          <button key={item.key} aria-pressed={month.key === item.key}
            aria-label={`${item.key}, ${item.total} ${item.total === 1 ? 'memory' : 'memories'}`}
            onClick={() => setSelected(item.key)}>
            <span className="activity-column">
              <span className="activity-bar" style={{ height: (item.total / peak) * 100 + '%' }}>
                {item.total > 0 && <span>{item.total}</span>}
              </span>
            </span>
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}
