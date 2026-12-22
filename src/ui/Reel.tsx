import { Hub } from './Hub';
import { packRadius } from './reelPack';

/** One reel on the new-tape screen: the tape wound on it, and the hub. */
export function Reel({ amount }: { amount: number }) {
  return (
    <svg className="reel" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="reel-pack" cx="50" cy="50" r={packRadius(amount)} />
      <g transform="translate(50 50) scale(0.27)">
        <Hub />
      </g>
    </svg>
  );
}
