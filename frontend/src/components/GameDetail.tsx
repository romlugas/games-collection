import { useEffect, useMemo, useState } from 'react';
import { deleteGame, getGame, refreshMetadata, updateGame } from '../api';
import type { Game } from '../types';
import { Cover } from './Cover';
import { GameForm } from './GameForm';
import { Modal } from './Modal';
import { Stars } from './Stars';
import { StatusBadge } from './StatusBadge';

function plainText(s: string): string {
  // RAWG descriptions can contain HTML; render as text only (never as markup).
  if (!/[<&]/.test(s)) return s;
  const doc = new DOMParser().parseFromString(s.replace(/<br\s*\/?>|<\/p>/gi, '\n'), 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

export function GameDetail({
  id,
  initial,
  metadataEnabled,
  platforms,
  onClose,
  onChanged,
  onDeleted,
}: {
  id: number;
  initial?: Game;
  metadataEnabled: boolean;
  platforms: string[];
  onClose: () => void;
  onChanged: (g: Game) => void;
  onDeleted: (id: number) => void;
}) {
  const [game, setGame] = useState<Game | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm-delete'>('view');
  const [busy, setBusy] = useState<'refresh' | 'delete' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getGame(id)
      .then((g) => live && setGame(g))
      .catch((e: unknown) => live && setLoadError(e instanceof Error ? e.message : 'Failed to load'));
    return () => {
      live = false;
    };
  }, [id]);

  const description = useMemo(() => (game?.description ? plainText(game.description) : null), [game]);

  if (!game) {
    return (
      <Modal title="Game" onClose={onClose}>
        {loadError ? <p className="form-error center">{loadError}</p> : <p className="muted center">Loading…</p>}
      </Modal>
    );
  }

  const refresh = async () => {
    setBusy('refresh');
    setActionError(null);
    try {
      const g = await refreshMetadata(game.id);
      setGame(g);
      onChanged(g);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Refresh failed');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    setActionError(null);
    try {
      await deleteGame(game.id);
      onDeleted(game.id);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Delete failed');
      setBusy(null);
    }
  };

  if (mode === 'edit') {
    return (
      <Modal title={`Edit — ${game.title}`} onClose={onClose}>
        <GameForm
          initial={{
            title: game.title,
            platform: game.platform,
            status: game.status,
            rating: game.rating,
            notes: game.notes ?? '',
          }}
          platformOptions={platforms}
          submitLabel="Save changes"
          onCancel={() => setMode('view')}
          onSubmit={async (v) => {
            const g = await updateGame(game.id, v);
            setGame(g);
            onChanged(g);
            setMode('view');
          }}
        />
      </Modal>
    );
  }

  const released = formatDate(game.releaseDate);
  return (
    <Modal title={game.title} onClose={onClose} wide>
      <div className="detail">
        <Cover src={game.coverUrl} title={game.title} className="cover-detail" />
        <div className="detail-info">
          <div className="detail-meta">
            <span className="platform-chip">{game.platform}</span>
            <StatusBadge status={game.status} />
          </div>
          <Stars rating={game.rating} />
          <dl className="detail-facts">
            {released && (
              <>
                <dt>Released</dt>
                <dd>{released}</dd>
              </>
            )}
            {game.genres.length > 0 && (
              <>
                <dt>Genres</dt>
                <dd>
                  {game.genres.map((g) => (
                    <span key={g} className="genre-chip">
                      {g}
                    </span>
                  ))}
                </dd>
              </>
            )}
            <dt>Added</dt>
            <dd>{formatDate(game.createdAt)}</dd>
          </dl>
          {game.notes && (
            <section>
              <h3>Notes</h3>
              <p className="prewrap">{game.notes}</p>
            </section>
          )}
          {description && (
            <section>
              <h3>Description</h3>
              <p className="prewrap description">{description}</p>
            </section>
          )}
        </div>
      </div>
      {actionError && <p className="form-error">{actionError}</p>}
      {mode === 'confirm-delete' ? (
        <div className="confirm">
          <p>
            Delete <strong>{game.title}</strong> from your collection? This can’t be undone.
          </p>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setMode('view')} disabled={busy === 'delete'}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={remove} disabled={busy === 'delete'}>
              {busy === 'delete' ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </div>
      ) : (
        <div className="form-actions">
          <button type="button" className="btn btn-danger-outline" onClick={() => setMode('confirm-delete')}>
            Delete
          </button>
          {metadataEnabled && game.rawgId != null && (
            <button type="button" className="btn" onClick={refresh} disabled={busy !== null}>
              {busy === 'refresh' ? 'Refreshing…' : 'Refresh metadata'}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => setMode('edit')}>
            Edit
          </button>
        </div>
      )}
    </Modal>
  );
}
