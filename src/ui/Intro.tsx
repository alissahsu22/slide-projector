import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';
import { isMusicMuted, startMusic } from '../audio/music';
import { playRewindClacks, playSound, unlockAudio } from '../audio/sounds';
import { setCreateOpen, setEntered, useExperience } from '../state/store';
import { focusRoom, ROOM_ID } from './roomFocus';
import { CassetteArt } from './CassetteArt';
import { coverPackRadius } from './coverPack';
import { drawLooseTape } from './looseTape';
import { setTapeDropping, tipPose } from './tapeTumble';
import { useDialogFocus } from './useDialogFocus';

/** Matches the `.intro.is-leaving` opacity transition in index.css. */
const LEAVE_MS = 450;

/** Seconds the loose tape takes to wind back in. */
const REEL_S = 1.5;

type Choice = 'tape' | 'look';

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Opening screen: a cassette with its tape spilled out. Its centre key (or
 * Enter) winds the tape back in, then the cassette tips over to the right like a
 * cube, falls, and lands as the new-tape screen. Looking around first enters the
 * room as it ships, with the built-in tapes as examples.
 */
export function Intro() {
  const entered = useExperience((s) => s.entered);
  const [leaving, setLeaving] = useState(false);
  const [reeling, setReeling] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cassetteRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  /** Written by the timeline, read by the draw loop. */
  const motion = useRef({ reeled: 0, x: 0, y: 0, deg: 0 });
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const shown = !entered || leaving;
  const open = !entered && !leaving;
  useDialogFocus(open, contentRef);

  // Runs after useDialogFocus has focused the first control, and takes focus
  // back to the dialog itself.
  useEffect(() => {
    if (open) contentRef.current?.focus({ preventScroll: true });
  }, [open]);

  // Draws the loose tape and puts the cassette and reels where the timeline has
  // them. Reduced motion gets one still frame.
  useEffect(() => {
    if (!shown) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const sheet = canvas;
    const pen = ctx;
    const cassette = cassetteRef.current;
    const packs = cassette?.querySelectorAll('.cover-pack');
    let width = 0;
    let center = { x: 0, y: 0 };

    function measure() {
      const stage = stageRef.current;
      if (!stage) return;
      const box = sheet.getBoundingClientRect();
      const rect = stage.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = rect.width;
      center = {
        x: rect.left - box.left + rect.width / 2,
        y: rect.top - box.top + rect.height / 2,
      };
      sheet.width = Math.round(box.width * ratio);
      sheet.height = Math.round(box.height * ratio);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function draw(time: number) {
      const { reeled, x, y, deg } = motion.current;
      pen.clearRect(0, 0, sheet.width, sheet.height);
      drawLooseTape(pen, { ...center, width, reeled, time });
      const radius = String(coverPackRadius(reeled));
      packs?.forEach((pack) => pack.setAttribute('r', radius));
      if (cassette) {
        cassette.style.transform = `translate(${x}px, ${y}px) rotate(${deg}deg)`;
        cassette.style.setProperty('--spin', `${reeled * -1500}deg`);
      }
    }

    measure();
    draw(0);
    const still = reducedMotion();
    const onResize = () => {
      measure();
      if (still) draw(0);
    };
    window.addEventListener('resize', onResize);
    if (!still) gsap.ticker.add(draw);
    return () => {
      window.removeEventListener('resize', onResize);
      gsap.ticker.remove(draw);
    };
  }, [shown]);

  useEffect(() => () => void timeline.current?.kill(), []);

  function reelIn() {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) {
      enter('tape');
      return;
    }
    const { width: w, height: h } = rect;
    const state = motion.current;
    // Tipping carries the cassette right and stands it up tall, so the view
    // pans just enough to keep it in frame.
    const end = tipPose(90, w, h);
    const { clientWidth, clientHeight } = document.documentElement;
    const room = Math.min(clientWidth * 0.24, clientWidth / 2 - h / 2 - 12);
    const follow = Math.min(1, Math.max(0, room) / end.x);
    const top = rect.top + h / 2 + end.y - w / 2;
    const pan = Math.max(0, 28 - top);
    const tip = { deg: 0 };
    const place = () => {
      const pose = tipPose(tip.deg, w, h);
      state.x = pose.x * follow;
      state.y = pose.y + pan * Math.min(1, tip.deg / 90);
      state.deg = pose.deg;
    };
    if (!isMusicMuted()) playRewindClacks(16, REEL_S * 1000);
    setReeling(true);
    const tl = gsap.timeline();
    timeline.current = tl;
    tl.to(state, { reeled: 1, duration: REEL_S, ease: 'power2.in' })
      .to(tip, { deg: 90, duration: 0.6, ease: 'power2.in', onUpdate: place }, '+=0.12')
      .call(() => playSound('pickup'))
      // Rocks on its end, then goes over the edge.
      .to(tip, { deg: 86, duration: 0.09, ease: 'power1.out', onUpdate: place })
      .to(tip, { deg: 90, duration: 0.09, ease: 'power1.in', onUpdate: place })
      .to(tip, { deg: 125, duration: 0.36, ease: 'power2.in', onUpdate: place }, '+=0.06')
      .addLabel('fall')
      .to(state, { y: `+=${clientHeight + w}`, duration: 0.5, ease: 'power1.in' }, 'fall')
      .to(state, { x: `+=${w * 0.12}`, deg: 215, duration: 0.5, ease: 'none' }, 'fall')
      .call(
        () => {
          setTapeDropping(true);
          enter('tape');
        },
        undefined,
        'fall+=0.3',
      );
  }

  function choose(choice: Choice) {
    if (!open || reeling) return;
    unlockAudio();
    startMusic();
    if (choice === 'tape' && !reducedMotion()) reelIn();
    else enter(choice);
  }

  // A second press while the tape is moving skips to the end.
  useEffect(() => {
    if (!reeling || leaving) return;
    const skip = () => timeline.current?.progress(1);
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !['Enter', ' ', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      skip();
    };
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', onKey);
    };
  }, [reeling, leaving]);

  function enter(choice: Choice) {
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
    if (!open || reeling) return;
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

  if (!shown) return null;

  return (
    <div className={`intro ${leaving ? 'is-leaving' : ''} ${reeling ? 'is-reeling' : ''}`}>
      <canvas ref={canvasRef} className="intro-tape" aria-hidden="true" />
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
        <div ref={stageRef} className="intro-stage">
          <div ref={cassetteRef} className="cassette">
            <CassetteArt />
            <h1 className="intro-title" id="intro-title">
              Upstairs
            </h1>
            <p className="sr-only" id="intro-lead">
              Save your memories as tapes you can watch.
            </p>
            <span className="cassette-side" aria-hidden="true">
              A
            </span>
            <span className="cassette-length" aria-hidden="true">
              50
            </span>
            <button type="button" className="intro-start" onClick={() => choose('tape')}>
              <span>Make a</span> <span>tape</span>
            </button>
          </div>
        </div>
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
