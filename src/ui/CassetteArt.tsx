import { SPILLED } from './coverPack';
import { Hub, Screw } from './Hub';

/** The opening cassette: a dark shell with a striped paper label. */
export function CassetteArt() {
  return (
    <svg className="cassette-art" viewBox="0 0 1000 630" aria-hidden="true" focusable="false">
      <defs>
        {/* Lamplight from the upper left, the way it falls across the room. */}
        <linearGradient id="cassette-lamp" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffcf8a" stopOpacity="0.2" />
          <stop offset="0.45" stopColor="#ffcf8a" stopOpacity="0.03" />
          <stop offset="1" stopColor="#0a0402" stopOpacity="0.34" />
        </linearGradient>
        <clipPath id="cassette-panel">
          <rect x="186" y="186" width="628" height="188" />
        </clipPath>
        <clipPath id="cassette-label">
          <rect x="78" y="62" width="844" height="400" rx="16" />
        </clipPath>
      </defs>

      <rect className="art-side" y="18" width="1000" height="630" rx="24" />
      <rect className="art-shell" width="1000" height="630" rx="24" />

      <path className="art-glint" d="M24 2H976" />

      <g clipPath="url(#cassette-label)">
        <rect className="art-paper" x="78" y="62" width="844" height="400" />
        <path className="art-line" d="M78 80H922M78 384H922M78 397H922" />
        <rect className="art-panel" x="78" y="186" width="844" height="188" />
        <rect className="art-shell" x="186" y="186" width="628" height="188" />
        <path className="art-line" d="M78 186H922M78 374H922M186 186V374M814 186V374" />
        <rect className="art-ink" x="700" y="397" width="104" height="65" />
      </g>

      <g clipPath="url(#cassette-panel)">
        <circle className="cover-pack" cx="262" cy="280" r={SPILLED} />
        <circle className="cover-pack" cx="738" cy="280" r={SPILLED} />
      </g>
      <g transform="translate(262 280)">
        <Hub />
      </g>
      <g transform="translate(738 280)">
        <Hub />
      </g>

      <path className="art-mould" d="M206 630L236 490H764L794 630" />
      <g className="art-ink">
        <circle cx="300" cy="580" r="17" />
        <circle cx="392" cy="556" r="17" />
        <circle cx="500" cy="548" r="17" />
        <circle cx="608" cy="556" r="17" />
        <circle cx="700" cy="580" r="17" />
        <path d="M250 620H400V634H250ZM440 620H560V634H440ZM600 620H750V634H600Z" />
      </g>
      {[
        [40, 40],
        [960, 40],
        [40, 590],
        [960, 590],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
          <Screw />
        </g>
      ))}
      <rect width="1000" height="648" rx="24" fill="url(#cassette-lamp)" />
    </svg>
  );
}
