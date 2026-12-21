import { useState, type CSSProperties } from 'react';
import { consoleHue } from '../consoleModel';
import { useLogoInfo } from '../logoImage';
import { photoOptions, type ConsolePicture } from '../consolePhotos';
import { ConsoleTile } from './ConsoleParts';

type Size = 'lg' | 'sm';

type MediaProps = { console: ConsolePicture; size?: Size };

export function ConsoleMedia({ console: c, size }: MediaProps) {
  const urls = photoOptions(c);
  // A new selection must retry from the first candidate even after a broken image.
  return <Photo key={urls.join('|')} urls={urls} console={c} size={size} />;
}

function Photo({ console: c, urls, size }: MediaProps & { urls: string[] }) {
  const [index, setIndex] = useState(0);
  const url = urls[index];
  if (!url) return <ConsoleLogo console={c} size={size} />;
  return (
    <div className={`ctile console-photo${size ? ' ' + size : ''}`} style={{ '--h': consoleHue(c.platform) } as CSSProperties} aria-hidden="true">
      <img key={url} className="hardware-art console-photo-img" src={url} alt=""
        loading={size === 'lg' ? 'eager' : 'lazy'} onError={() => setIndex(index + 1)} />
    </div>
  );
}

// Logo management always shows the actual IGDB image, independently of the photo.
export function ConsoleLogo({ console: c, size }: MediaProps) {
  return c.imageUrl ? <LogoPlate url={c.imageUrl} console={c} size={size} /> : <ConsoleTile console={c} size={size} />;
}

function LogoPlate({ url, console: c, size }: MediaProps & { url: string }) {
  const info = useLogoInfo(url);
  if (info === 'failed') return <ConsoleTile console={c} size={size} />;
  const crop = info?.crop;
  return (
    <div className={`cplate ${info?.plate ?? 'light'}${size ? ` ${size}` : ''}`} style={{ '--h': consoleHue(c.platform) } as CSSProperties} aria-hidden="true">
      <div className="cplate-fit">
        {info && crop ? (
          // An SVG viewBox crops in every browser (object-view-box is not available on iPhone or iPad).
          <svg viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`} preserveAspectRatio="xMidYMid meet" focusable="false">
            <image href={url} width={info.width} height={info.height} />
          </svg>
        ) : (
          // Hidden until measured, so a white logo never flashes on the light plate.
          <img src={url} alt="" className={info ? undefined : 'measuring'} />
        )}
      </div>
      <span className="cplate-strip" />
    </div>
  );
}
