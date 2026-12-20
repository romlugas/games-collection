import { useId } from 'react';

// Saturne, the Games Collection mark. The adjacent title supplies the accessible name.
const ring = 'M1.9 22.7C3.45 27.5 32.1 17.1 30.2 9.3';

export function ProductMark({ size }: { size: number }) {
  // The compact rail and the phone menu can both be mounted.
  const maskId = useId();
  return (
    <svg className="product-mark" width={size} height={size} viewBox="0 0 32 32"
      aria-hidden="true" focusable="false" fill="currentColor">
      <path fill="var(--ss-gold)" d="M1.12 23Q.6 20.7 6.1 15.8Q2.45 20.1 2.68 22.55ZM31.02 9.17Q30.15 4.1 19.3 8.92Q29.1 6.37 29.38 9.57Z" />
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32">
          <rect width="32" height="32" fill="white" />
          <path d={ring} stroke="black" strokeWidth="4" fill="none" />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <g transform="translate(2.88 3) scale(.82)" fillRule="evenodd">
          <path d="M15 7H9.9C5.7 7 4.7 9.5 3.8 13.5L2.1 22C1.4 26.4 5.4 28 8.2 25.2L12.5 21H15ZM8 10.6v2.6H5.4v2.9H8v2.6h2.9v-2.6h2.6v-2.9h-2.6v-2.6Z" />
          <path fill="var(--ss-gold)" d="M17 7h5.1c4.2 0 5.2 2.5 6.1 6.5l1.7 8.5c.7 4.4-3.3 6-6.1 3.2L19.5 21H17ZM21.85 10.85a1.75 1.75 0 1 0 3.5 0 1.75 1.75 0 1 0-3.5 0ZM18.35 14.15a1.75 1.75 0 1 0 3.5 0 1.75 1.75 0 1 0-3.5 0Z" />
        </g>
      </g>
      <path d={ring} stroke="var(--ss-gold)" strokeWidth="1.7" fill="none" />
    </svg>
  );
}
