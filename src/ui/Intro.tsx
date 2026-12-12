import { useEffect, useRef, useState } from 'react';
import { startMusic } from '../audio/music';
import { unlockAudio } from '../audio/sounds';
import { setCreateOpen, setEntered, useExperience } from '../state/store';
import { focusRoom, ROOM_ID } from './roomFocus';
import { useDialogFocus } from './useDialogFocus';

/** Matches the `.intro.is-leaving` opacity transition in index.css. */
const LEAVE_MS = 450;

type Choice = 'tape' | 'look';

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Opening screen. Starting a tape (or pressing Enter) goes straight into the
 * new-tape flow; looking around first enters the room as it ships, with the
 * built-in tapes as examples.
 */
export function Intro() {
  const entered = useExperience((s) => s.entered);
  const [leaving, setLeaving] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const open = !entered && !leaving;
  useDialogFocus(open, contentRef);

  // Runs after useDialogFocus has focused the first control, and takes focus
  // back to the dialog itself.
  useEffect(() => {
    if (open) contentRef.current?.focus({ preventScroll: true });
  }, [open]);

  function choose(choice: Choice) {
    if (!open) return;
    unlockAudio();
    startMusic();
    // The room mounts under the overlay as it fades, so it is ready when the
    // overlay is gone.
    setLeaving(true);
    setEntered();
    // Land on the room, so the arrows and Enter work at once, and so closing
    // the new-tape dialog has somewhere sensible to return to.
    window.requestAnimationFrame(() => {
      focusRoom();
      if (choice === 'tape') setCreateOpen(true);
    });
  }

  // Enter starts a tape from anywhere on this screen. A focused button or link
  // already answers Enter itself, so leave those alone.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      const root = contentRef.current;
      // From the dialog itself, Tab goes to the button and Shift+Tab to the
      // link, so focus never leaves the screen.
      if (event.key === 'Tab' && root && document.activeElement === root) {
        event.preventDefault();
        root.querySelector<HTMLElement>(event.shiftKey ? '.intro-look' : '.intro-start')?.focus();
        return;
      }
      if (event.key !== 'Enter' || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('button, a[href]')) return;
      event.preventDefault();
      choose('tape');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (!leaving) return;
    const done = window.setTimeout(
      () => {
        // If nothing else claimed focus while the overlay faded (the new-tape
        // dialog does), hand it to the room rather than dropping it on <body>.
        const active = document.activeElement;
        if (!active || active === document.body || active.closest('.intro')) focusRoom();
        setLeaving(false);
      },
      reducedMotion() ? 0 : LEAVE_MS,
    );
    return () => window.clearTimeout(done);
  }, [leaving]);

  if (entered && !leaving) return null;

  return (
    <div className={leaving ? 'intro is-leaving' : 'intro'}>
      <div
        ref={contentRef}
        className="intro-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="intro-title"
        aria-describedby="intro-lead"
        // The dialog takes focus first, not the button, so the button's focus
        // ring only appears once someone actually tabs to it. Enter still
        // starts a tape from here.
        tabIndex={-1}
      >
        <h1 className="intro-title" id="intro-title">
          Make a <span className="intro-title-end">tape.</span>
        </h1>
        <p className="intro-lead" id="intro-lead">
          Save your memories as tapes you can watch.
        </p>
        <button
          type="button"
          className="intro-start"
          onClick={() => choose('tape')}
        >
          Start a tape
        </button>
        <a
          className="intro-look"
          href={`#${ROOM_ID}`}
          onClick={(event) => {
            event.preventDefault();
            choose('look');
          }}
        >
          or look around first
        </a>
      </div>
    </div>
  );
}
