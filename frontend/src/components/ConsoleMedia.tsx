import type { CSSProperties } from 'react';
import { consoleHue } from '../consoleModel';
import { useLogoInfo } from '../logoImage';
import type { Console } from '../types';
import { ConsoleTile } from './ConsoleParts';

type Size = 'lg' | 'sm';

/**
 * ADR-19: a console's picture. With a logo: the logo on a neutral plate chosen from its own ink (same in both
 * themes), a thin band in the family colour, cropped to its visible pixels. Without: the generated tile.
 * Decorative: the platform is always written next to it.
 */
export function ConsoleMedia({ console: c, size }: { console: Pick<Console, 'platform' | 'edition' | 'imageUrl'> & Partial<Pick<Console, 'modelLabel'>>; size?: Size }) {
  return c.imageUrl ? <LogoPlate url={c.imageUrl} console={c} size={size} /> : <ConsoleTile console={c} size={size} />;
}

function LogoPlate({ url, console: c, size }: { url: string; console: Pick<Console, 'platform' | 'edition'> & Partial<Pick<Console, 'modelLabel'>>; size?: Size }) {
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
