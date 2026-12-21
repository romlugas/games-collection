import { useId } from 'react';
import { PLATFORM_GROUPS } from '../platformList';

// Decorative family illustrations. Fallback when both photography and the IGDB logo are unavailable.
export function HardwareArt({ platform, variant }: { platform: string; variant: string }) {
  const id = useId();
  const continuous = platform.startsWith('Switch') || /PSP|PS Vita|Game Gear/.test(platform);
  const portable = PLATFORM_GROUPS.some(group => group.label === 'Handheld consoles' && group.platforms.includes(platform));
  const folding = /DS/.test(platform) || (platform === 'Game Boy Advance' && /SP|AGS/i.test(variant));
  const portrait = platform.startsWith('Game Boy') && platform !== 'Game Boy Advance';
  const ink = /platinum|white|classic|silver/i.test(variant) ? '#ece8dd'
    : /purple|grape/i.test(variant) ? '#ac95f7' : /yellow|pokémon/i.test(variant) ? '#ffca67'
    : /slim|digital/i.test(variant) ? '#b7c6db' : 'hsl(var(--h) 54% 66%)';
  const fill = (name: string) => 'url(#' + id + name + ')';
  const cross = (x: number, y: number) => (
    <path transform={`translate(${x} ${y})`} d="M-5-15h10v10h10V5H5v10H-5V5h-10V-5h10Z" fill="#222638" stroke="#101323" strokeWidth="2" strokeLinejoin="round" />
  );
  const keys = (x: number, y: number) => (
    <g transform={`translate(${x} ${y}) rotate(-28)`} stroke="#181932" strokeWidth="2">
      <circle r="8" cx="-10" fill="#33354b" /><circle r="8" cx="10" fill="#ffd68b" />
    </g>
  );
  const screen = (x: number, y: number, w: number, h: number) => (
    <svg x={x} y={y} width={w} height={h} viewBox="0 0 120 80" preserveAspectRatio="none">
      <rect width="120" height="80" fill={fill('sky')} />
      <circle cx="78" cy="35" r="18" fill="#ffe5aa" />
      <path d="M0 53 24 31 43 50 56 41 80 61 108 33 120 47V80H0Z" fill="#67456e" />
      <path d="M0 42 13 54 32 41 65 68 90 53 97 60 120 41V80H0Z" fill="#292544" />
      <path d="M0 59 43 72 120 60V80H0Z" fill="#14182b" />
      <path d="M17 16h2m8 6h1m17-12h2m51 9h2" stroke="#ffe0a2" strokeWidth="2" />
    </svg>
  );
  return (
    <svg className="hardware-art" viewBox="0 0 320 188" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id+'case'} x2="0.35" y2="1">
          <stop stopColor="#ffffff" stopOpacity=".5" /><stop offset=".4" stopColor="#fff" stopOpacity=".05" />
          <stop offset="1" stopColor="#161633" stopOpacity=".32" />
        </linearGradient>
        <linearGradient id={id+'sky'} x2="0" y2="1">
          <stop stopColor="#373361" /><stop offset=".54" stopColor="#e6807a" /><stop offset="1" stopColor="#ffc17a" />
        </linearGradient>
        <radialGradient id={id+'shadow'}><stop stopColor="#060417" stopOpacity=".7" /><stop offset="1" stopColor="#060417" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="160" cy="169" rx="136" ry="15" fill={fill('shadow')} />
      {folding ? (
        <g transform="rotate(-7 160 94)">
          <rect x="83" y="18" width="154" height="91" rx="12" fill={ink} />
          <rect x="86" y="20" width="148" height="84" rx="10" fill="#1e2035" />
          {screen(102,27,116,69)}
          <path d="M86 106H234L253 149Q255 164 239 164H81Q65 164 67 149Z" fill="#171930" />
          <path d="M86 104H234L253 149Q255 158 239 158H81Q65 158 67 149Z" fill={ink} />
          <rect x="89" y="100" width="142" height="9" rx="4" fill="#55566c" />
          {cross(108,132)}{keys(211,132)}
          <rect x="139" y="116" width="42" height="33" rx="6" fill="#222638" opacity=".55" />
          <path d="M148 124h24m-24 6h24m-24 6h24" stroke={ink} strokeWidth="2" />
        </g>
      ) : portrait ? (
        <g transform="rotate(-12 160 94)">
          <rect x="101" y="19" width="119" height="154" rx="17" fill="#11162a" />
          <rect x="101" y="13" width="119" height="154" rx="17" fill={ink} />
          <rect x="101" y="13" width="119" height="154" rx="17" fill={fill('case')} />
          <rect x="111" y="24" width="99" height="78" rx="10" fill="#202138" />
          {screen(119,31,83,60)}
          {cross(129,125)}{keys(190,122)}
          <path d="M146 151h10m7 0h10" stroke="#43445e" strokeWidth="5" strokeLinecap="round" />
        </g>
      ) : portable || continuous ? (
        <g transform="rotate(-8 160 94)">
          <rect x="35" y="46" width="250" height="111" rx="38" fill="#101426" />
          <rect x="35" y="39" width="250" height="111" rx="38" fill={ink} />
          <rect x="35" y="39" width="250" height="111" rx="38" fill={fill('case')} />
          <rect x="88" y="44" width="144" height="101" rx="10" fill="#181c2f" />
          {screen(96,51,128,87)}
          {cross(62,90)}{keys(258,86)}
          <path d="M52 119h19m-15 6h15m175-5h9m6 0h8" stroke="#44415a" strokeWidth="4" strokeLinecap="round" />
        </g>
      ) : (
        <g strokeLinejoin="round">
          <path d="M38 85 120 33 270 66V117L185 165 38 132Z" fill="#12172d" />
          <path d="M38 82 120 31 270 64 185 115Z" fill={ink} />
          <path d="M38 82 120 31 270 64 185 115Z" fill={fill('case')} />
          <path d="M38 82 185 115V156L38 124Z" fill="#353851" />
          <path d="M185 115 270 64V105L185 156Z" fill="#212439" />
          <path d="M51 98 131 116" stroke="#101123" strokeWidth="6" strokeLinecap="round" />
          <path d="M154 131 172 135" stroke="#8ff5d0" strokeWidth="3" strokeLinecap="round" />
          {[0,1,2,3].map(i=><path key={i} d={`M${112+i*10} ${76+i*2}l42-26`} stroke="#1b213b" strokeOpacity=".48" strokeWidth="4" />)}
          <g transform="translate(234 134) rotate(12) scale(.8)">
            <path d="M-43-23Q-65-19-68 37Q-61 53-32 19H32Q61 53 68 37Q65-19 43-23Z" fill={ink} stroke="#16182a" strokeWidth="4" />
            {cross(-36,0)}{keys(36,0)}
          </g>
        </g>
      )}
    </svg>
  );
}
