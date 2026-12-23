// Shradsoft Orbit. The original Saturne component is kept in ProductMark.tsx.
const arc = 'M25 106 Q25 95 35 89 L155 10 Q160 6 169 6 H178 Q186 6 193 11 L267 60 Q272 63 272 67 V96 L171 67 Q167 66 164 68 L86 118 Q78 124 83 133 L130 188 L30 126 Q25 123 25 118Z';

export function AppMark({ size }: { size: number }) {
  return (
    <svg className="product-mark" width={size} height={size} viewBox="0 0 300 300"
      aria-hidden="true" focusable="false" fill="currentColor">
      <path d={arc} />
      <path transform="rotate(180 150 150)" d={arc} />
      <path fill="#E0B967" d="M150 123L177 150L150 177L123 150Z" />
    </svg>
  );
}

// A, T and S from shradsoft-logo-on-light.svg. The L uses the F's stem and angled terminal.
const letterA = 'M0 100L51 0H62L113 100H99L56.5 15L14 100Z';

export function AtlasWordmark({ height }: { height: number }) {
  return (
    <>
      <span className="sr-only">Atlas</span>
      <svg className="atlas-wordmark" height={height} viewBox="0 0 583 100"
        aria-hidden="true" focusable="false" fill="currentColor">
        <path d={letterA} />
        <path transform="translate(110)" d="M0 0H103V11H57.5V100H45.5V11H0Z" />
        <path transform="translate(240)" d="M0 0H12V89H90L81 100H0Z" />
        <path transform="translate(343)" d={letterA} />
        <path transform="translate(477)" d="M105 0L96 11H28Q12 11 12 27Q12 40 27 42L80 47Q106 49 106 73Q106 100 78 100H0L9 89H78Q94 89 94 74Q94 60 79 58L26 53Q0 51 0 27Q0 0 28 0Z" />
      </svg>
    </>
  );
}
