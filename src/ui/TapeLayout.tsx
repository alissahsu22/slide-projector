import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { playSound } from '../audio/sounds';
import { Screw } from './Hub';
import { Reel } from './Reel';
import { isTapeDropping, setTapeDropping } from './tapeTumble';
import { useDialogFocus } from './useDialogFocus';

/** Matches `tape-drop` in index.css: when it first touches down, and the end. */
const LAND_MS = 420;
const DROP_MS = 800;

type Props = {
  closing: boolean;
  /** Leaves by falling off the screen, on its way to the crate. */
  dropOut: boolean;
  titleId: string;
  heading: string;
  dropActive: boolean;
  /** How much of the tape is used, 0 to 1. Winds from the left reel to the right. */
  filled: number;
  /** Memories on the tape; the reels turn as it changes. */
  turns: number;
  /** Keeps the reels turning while photos are prepared. */
  winding: boolean;
  onBackdropMouseDown: (event: MouseEvent<HTMLDivElement>) => void;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
  label: ReactNode;
  featured: ReactNode;
  strip?: ReactNode;
  prompts: ReactNode;
  notes: ReactNode;
};

function TapeScrews() {
  return (
    <>
      {['tl', 'tr', 'bl', 'br'].map((corner) => (
        <svg key={corner} className={`tape-screw is-${corner}`} viewBox="-15 -15 30 30" aria-hidden="true" focusable="false">
          <Screw />
        </svg>
      ))}
    </>
  );
}

/** The new-tape dialog, laid out as the cassette being made. */
export function TapeLayout({
  closing,
  dropOut,
  titleId,
  heading,
  dropActive,
  filled,
  turns,
  winding,
  onBackdropMouseDown,
  onDragOver,
  onDragLeave,
  onDrop,
  label,
  featured,
  strip,
  prompts,
  notes,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dropping, setDropping] = useState(isTapeDropping);
  useDialogFocus(true, dialogRef);

  useEffect(() => {
    if (!dropping) return;
    const land = window.setTimeout(() => playSound('insert'), LAND_MS);
    const done = window.setTimeout(() => {
      setTapeDropping(false);
      setDropping(false);
    }, DROP_MS);
    return () => {
      window.clearTimeout(land);
      window.clearTimeout(done);
    };
  }, [dropping]);

  return (
    <div
      className={`create-overlay tape-overlay ${closing ? 'is-closing' : ''} ${dropOut ? 'is-dropping-out' : ''} ${dropping ? 'is-dropping' : ''}`}
      role="presentation"
      onMouseDown={onBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        className="tape-desk"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
        onDragOver={onDragOver}
        onDragLeave={(event) => {
          const next = event.relatedTarget;
          if (next instanceof Node && event.currentTarget.contains(next)) return;
          onDragLeave();
        }}
        onDrop={onDrop}
      >
        <h2 className="sr-only" id={titleId}>
          {heading}
        </h2>
        <div
          className={`tape-shell ${winding ? 'is-winding' : ''} ${dropActive ? 'is-drop' : ''}`}
          style={{ '--spin': `${turns * -75}deg` } as CSSProperties}
        >
          <TapeScrews />
          <div className="tape-field">
            <div className="tape-label">{label}</div>
            <div className="tape-window">
              <Reel amount={1 - filled} />
              <div className="album-frame">
                <div className="album-frame-inner">{featured}</div>
              </div>
              <Reel amount={filled} />
            </div>
            <div className="tape-strip">{strip}</div>
          </div>
          <div className="tape-base">
            <div className="tape-foot">{prompts}</div>
          </div>
        </div>
        <div className="tape-notes">{notes}</div>
      </div>
    </div>
  );
}
