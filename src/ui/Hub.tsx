/** The toothed hole a reel turns on. Drawn around 0,0 with a radius of 60. */
export function Hub() {
  return (
    <g className="reel-hub">
      <circle className="hub-ring" r="60" />
      <circle className="hub-hole" r="50" />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <rect key={deg} className="hub-ring" x="-8" y="-54" width="16" height="22" rx="2" transform={`rotate(${deg})`} />
      ))}
    </g>
  );
}

/** A screw hole, around 0,0. */
export function Screw() {
  return (
    <>
      <circle className="art-ink" r="13" />
      <circle className="art-mould" r="13" />
      <path className="art-mould" d="M-7 0H7M0 -7V7" />
    </>
  );
}
