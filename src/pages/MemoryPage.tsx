import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, ChevronRight, Clapperboard, MapPin, Pencil, Star, Trash2 } from 'lucide-react';
import { useSalista } from '../store/SalistaContext';
import { MobileShell } from '../components/MobileShell';
import { MediaImage } from '../components/MediaImage';
import { StarRating } from '../components/StarRating';
import { formatName, memoryArt } from '../utils/diary';
import { readAndCompressImage } from '../utils/imageUpload';
import type { WatchMemory } from '../types/media';

export function MemoryPage() {
  const { id } = useParams();
  const { state } = useSalista();
  const memory = state.memories.find(item => item.id === id);
  return (
    <MobileShell showNav>
      <div className="diary-page memory-detail">
        {memory ? <MemoryEntry key={memory.id} memory={memory} /> : (
          <div className="diary-empty">
            <h1 className="ui-heading">Memory unavailable</h1>
            <Link to="/library" className="ui-link">Back to Library</Link>
          </div>
        )}
      </div>
    </MobileShell>
  );
}

function MemoryEntry({ memory }: { memory: WatchMemory }) {
  const { state, updateMemory, removeMemory } = useSalista();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [rating, setRating] = useState(memory.rating);
  const [note, setNote] = useState(memory.note);
  const art = memoryArt(memory, state);
  const image = photo ?? memory.photoUrl;
  const isCompletion = memory.completionPoster !== undefined;

  function startEdit() {
    setRating(memory.rating);
    setNote(['Logged in Salista.', 'Captured watch-time photo.'].includes(memory.note) ? '' : memory.note);
    setPhoto(undefined);
    setError('');
    setEditing(true);
  }

  async function choosePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    e.currentTarget.value = '';
    setBusy(true);
    setError('');
    try {
      setPhoto(await readAndCompressImage(file));
    } catch {
      setError('Could not read this photo. Try another image.');
    } finally {
      setBusy(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const saved = await updateMemory(memory.id, {rating, note, photoUrl: photo});
    setBusy(false);
    if (saved) {
      setEditing(false);
      setPhoto(undefined);
      setError('');
    }
  }

  return (
    <>
      <header className="diary-header">
        <Link to="/library" className="ui-link"><ArrowLeft size={17}/> Library</Link>
        {!editing && (
          <button className="ui-button" disabled={busy} onClick={startEdit}>
            <Pencil size={15} /> Edit memory
          </button>
        )}
      </header>
      {image || art ? (
        <div className="memory-image">
          <MediaImage src={image || art} fallbackSrc={art}
            alt={image ? 'Watch photo for ' + memory.title : memory.title + ' poster'}
            className="w-full max-h-[45dvh] object-contain" priority />
        </div>
      ) : (
        <div className="memory-image grid place-items-center h-36 text-accent"><Clapperboard size={48} /></div>
      )}
      <div>
        <p className="tracker-type">{formatName[memory.mediaType]}{isCompletion && ' · Finished'}</p>
        <h1 className="ui-heading my-2">{memory.title}</h1>
        <p className="text-sm text-muted">{memory.watchedAtLabel}</p>
        {memory.location && (
          <p className="flex items-center gap-2 mt-2 text-sm text-muted"><MapPin size={15} /> {memory.location}</p>
        )}
      </div>
      <input ref={input} type="file" className="hidden" accept="image/*" onChange={choosePhoto} />
      {editing ? (
        <form onSubmit={save} className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className="ui-button" disabled={busy} onClick={() => input.current?.click()}>
              <Camera size={18} />{image ? 'Change photo' : 'Add photo'}
            </button>
            {image && <button type="button" className="ui-link" disabled={busy} onClick={() => setPhoto('')}>Remove photo</button>}
          </div>
          {error && <p className="text-error" role="alert">{error}</p>}
          <StarRating value={rating} onChange={setRating} clearable disabled={busy} />
          <label className="block font-semibold">
            Memory note
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={4} maxLength={4000}
              placeholder="What will you remember about this one?"
              className="block w-full mt-2 rounded-2xl p-4 font-normal bg-panel border border-line" />
          </label>
          <div className="flex gap-3">
            <button type="button" className="ui-button" disabled={busy}
              onClick={() => { setEditing(false); setPhoto(undefined); }}>Cancel</button>
            <button className="ui-button ui-primary flex-1" disabled={busy} type="submit">Save memory</button>
          </div>
        </form>
      ) : (
        <>
          {memory.rating > 0 && <span className="diary-score"><Star size={17} /> {memory.rating.toFixed(1)} / 5</span>}
          {memory.note && <p className="whitespace-pre-wrap text-on-surface-variant">{memory.note}</p>}
          {!image && (
            <button className="ui-button ui-primary self-start" disabled={busy} onClick={() => {
              startEdit();
              input.current?.click();
            }}>
              <Camera size={18} /> Add photo
            </button>
          )}
          <div className="flex items-center justify-between border-t border-line pt-2">
            <Link className="ui-link" to={`/${isCompletion ? 'episode-guide' : 'movie'}/${encodeURIComponent(memory.mediaId)}`}>
              {isCompletion ? 'Episode guide' : 'View title'} <ChevronRight size={16} />
            </Link>
            <button className="ui-icon text-red-300" aria-label="Delete memory" disabled={busy}
              onClick={async () => {
                if (!window.confirm('Delete this memory and its photo? Your tracking history will stay.')) return;
                setBusy(true);
                if (await removeMemory(memory.id)) navigate('/library', {replace: true});
                setBusy(false);
              }}><Trash2 size={17} /></button>
          </div>
        </>
      )}
    </>
  );
}
