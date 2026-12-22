import { publicUrl } from '../lib/publicUrl';
import { SPILLED } from './coverPack';
import { Hub, Screw } from './Hub';

/** The opening cassette: a dark shell with a paper label. */
export function CassetteArt() {
  return (
    <svg className="cassette-art" viewBox="0 0 1000 630" aria-hidden="true" focusable="false">
      <defs>
        {/* Paper tooth, so the label isn't a flat fill. */}
        <pattern id="cassette-grain" width="256" height="256" patternUnits="userSpaceOnUse">
          <image href={publicUrl('paper-grain.webp')} width="256" height="256" />
        </pattern>
        <clipPath id="cassette-panel">
          <rect x="186" y="186" width="628" height="188" rx="94" />
        </clipPath>
      </defs>

      <rect className="art-side" y="18" width="1000" height="630" rx="24" />
      <rect className="art-shell" width="1000" height="630" rx="24" />

      {/* Stuck on by hand, so not quite square to the shell. */}
      <g transform="rotate(-0.45 500 260)">
        <rect className="art-paper" x="78" y="62" width="844" height="400" />
        <rect x="78" y="62" width="844" height="400" fill="url(#cassette-grain)" />
        <path className="art-rule" d="M78 398H922" />
      </g>
      <rect className="art-shell" x="186" y="186" width="628" height="188" rx="94" />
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
    </svg>
  );
}
