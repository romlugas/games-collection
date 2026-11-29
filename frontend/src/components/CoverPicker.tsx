import { useEffect, useRef, useState, type DragEvent } from 'react';

export const MAX_COVER_BYTES = 5 * 1024 * 1024;

/** Client-side pre-check; the server still decides (magic bytes, 5 MiB). Returns an error message or null. */
export function checkCoverFile(f: File): string | null {
  if (f.type && !f.type.startsWith('image/')) return 'That file is not an image. Use a JPG, PNG or WebP.';
  if (f.size > MAX_COVER_BYTES) return 'That image is larger than 5 MiB. Choose a smaller one.';
  return null;
}

/** Drop zone with preview. `accept="image/*"` lets phones offer the camera. */
export function CoverPicker({ file, onChange }: { file: File | null; onChange: (f: File | null) => void }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const take = (f: File | undefined) => {
    if (!f) return;
    const problem = checkCoverFile(f);
    setError(problem);
    if (!problem) onChange(f);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    take(e.dataTransfer.files[0]);
  };

  return (
    <div className="field">
      <span id="cover-label">Cover</span>
      <div
        className={`drop-zone ${over ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        {preview ? (
          <img src={preview} alt="Cover preview" className="drop-preview" />
        ) : (
          <span className="drop-hint muted">Drop an image here, or</span>
        )}
        <div className="drop-actions">
          <button type="button" className="btn" onClick={() => input.current?.click()} aria-describedby="cover-label">
            {file ? 'Replace image' : 'Choose image'}
          </button>
          {file && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onChange(null);
                setError(null);
              }}
            >
              Remove
            </button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <span className="muted drop-note">JPG, PNG or WebP, up to 5 MiB.</span>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
