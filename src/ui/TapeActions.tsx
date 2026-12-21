import { useEffect, useRef, useState } from 'react';
import { isMagazineSelectionLocked, requestPlay } from '../experience/controller';
import { revealInCrate } from '../experience/crateScroll';
import { getCollection, setCrateSelected, setCreateOpen, setEditingId, useExperience } from '../state/store';
import { isTransitional } from '../types/collection';
import type { GuideRect } from './guideAnchor';
import { getActionTarget, type ActionTarget } from './playTarget';
import { focusRoom } from './roomFocus';
import { useWebGLFailed } from './sceneStatus';

/** A key's hit area stays at least this tall on screen, over the 44px touch guideline. */
const MIN_HIT_PX = 48;
/** The hit area reaches this far (× the key's height) into the gap above the tape. */
const HIT_REACH_DOWN = 0.6;
const HIT_PAD_UP_PX = 6;
/** A key that pops up under a resting pointer doesn't light up straight away. */
const HOVER_ARM_MS = 480;

/** Screen gap kept between the PLAY / EDIT pair and the viewport's sides. */
const PAIR_EDGE_PX = 8;

/**
 * The pair pops up centred over its tape, so on the crate's last tape on a
 * phone EDIT can hang off the screen. Both keys slide in by the same amount.
 */
function keepPairOnScreen(): number {
  const play = getActionTarget('PLAY');
  const edit = getActionTarget('EDIT');
  const left = Math.min(play?.left ?? Infinity, edit?.left ?? Infinity);
  const right = Math.max(play?.right ?? -Infinity, edit?.right ?? -Infinity);
  if (!Number.isFinite(left) || !Number.isFinite(right)) return 0;
  const width = document.documentElement.clientWidth;
  if (left < PAIR_EDGE_PX) return PAIR_EDGE_PX - left;
  if (right > width - PAIR_EDGE_PX) return width - PAIR_EDGE_PX - right;
  return 0;
}

/** Follow a projected rect every frame. `size` lays the key's face out to match. */
function useFollow(
  ref: React.RefObject<HTMLElement | null>,
  action: ActionTarget,
  size: (el: HTMLElement, rect: GuideRect) => void,
): void {
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const el = ref.current;
      const rect = getActionTarget(action);
      if (el) {
        if (rect) {
          const dx = action === 'ADD' ? 0 : keepPairOnScreen();
          el.style.transform = `translate(${Math.round(rect.left + dx)}px, ${Math.round(rect.top)}px)`;
          el.style.width = `${Math.round(rect.right - rect.left)}px`;
          el.style.height = `${Math.round(rect.bottom - rect.top)}px`;
          size(el, rect);
          el.removeAttribute('data-offscreen');
        } else {
          el.setAttribute('data-offscreen', '');
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [ref, action, size]);
}

/** Type scaled to the key, as the old canvas face drew it: 72px on a 160px key. */
function sizeKey(el: HTMLElement, rect: GuideRect): void {
  const h = rect.bottom - rect.top;
  el.style.fontSize = `${(h * 0.45).toFixed(2)}px`;
  const down = h * HIT_REACH_DOWN;
  const up = Math.max(HIT_PAD_UP_PX, MIN_HIT_PX - h - down);
  el.style.setProperty('--hit-down', `${down.toFixed(1)}px`);
  el.style.setProperty('--hit-up', `${up.toFixed(1)}px`);
}

function noSize(): void {}

function ActionKey({
  action,
  label,
  name,
  onPress,
}: {
  action: 'PLAY' | 'EDIT';
  label: string;
  name: string;
  onPress: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [armed, setArmed] = useState(false);
  useFollow(ref, action, sizeKey);

  useEffect(() => {
    const id = window.setTimeout(() => setArmed(true), HOVER_ARM_MS);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <button
      ref={ref}
      type="button"
      className="tape-action"
      data-tape-action=""
      data-offscreen=""
      data-armed={armed ? '' : undefined}
      aria-label={name}
      onClick={onPress}
    >
      <span aria-hidden="true">{label}</span>
    </button>
  );
}

/**
 * The chosen tape's PLAY / EDIT keys, as real buttons laid over the spot the
 * tape pops them up to. One click or tap always lands, the keyboard reaches
 * them straight after the room, and only the current tape ever has a pair.
 */
export function TapeActions() {
  const id = useExperience((s) => s.crateSelectedId);
  const available = useExperience(
    (s) =>
      Boolean(s.crateSelectedId) &&
      s.collectionIds.includes(s.crateSelectedId ?? '') &&
      s.deletingId !== s.crateSelectedId &&
      s.arrivingId !== s.crateSelectedId &&
      s.mode !== 'CURATING' &&
      !isTransitional(s.mode) &&
      !s.orbitInspect &&
      !s.createOpen &&
      !s.editingId,
  );
  const webglFailed = useWebGLFailed();
  const collection = getCollection(id);
  if (!available || webglFailed || !collection) return null;
  // Keyed by tape, so a new choice gets fresh keys rather than inheriting focus or hover.
  return (
    <TapeKeys
      key={collection.id}
      id={collection.id}
      title={collection.title}
      editable={Boolean(collection.createdAt)}
    />
  );
}

function TapeKeys({ id, title, editable }: { id: string; title: string; editable: boolean }) {
  const holder = useRef<HTMLDivElement>(null);

  // Playing, deselecting or a flight starting takes these away; don't strand
  // keyboard focus on <body> when they go.
  useEffect(() => {
    const el = holder.current;
    return () => {
      if (el?.contains(document.activeElement) || document.activeElement === document.body) {
        window.requestAnimationFrame(() => {
          if (document.activeElement === document.body) focusRoom();
        });
      }
    };
  }, []);

  return (
    <div ref={holder} className="tape-actions">
      <ActionKey action="PLAY" label="PLAY" name={`Play ${title}`} onPress={() => requestPlay(id)} />
      {editable && (
        <ActionKey
          action="EDIT"
          label="EDIT"
          name={`Edit ${title}`}
          onPress={() => {
            setCrateSelected(null);
            setEditingId(id);
          }}
        />
      )}
    </div>
  );
}

/**
 * The crate's Add tape card is in the 3D scene; this lies over it so Tab and
 * Enter reach it too. Pointer input passes through to the card itself.
 */
export function AddTapeKey() {
  const ref = useRef<HTMLButtonElement>(null);
  const available = useExperience(
    (s) =>
      s.mode === 'CATALOG' &&
      !s.insertedId &&
      !s.orbitInspect &&
      !s.createOpen &&
      !s.editingId,
  );
  const webglFailed = useWebGLFailed();
  useFollow(ref, 'ADD', noSize);
  if (!available || webglFailed) return null;
  return (
    <button
      ref={ref}
      type="button"
      className="add-tape-key"
      data-offscreen=""
      onFocus={() => revealInCrate({ kind: 'add' })}
      onClick={() => {
        if (isMagazineSelectionLocked()) return;
        setCrateSelected(null);
        setCreateOpen(true);
      }}
    >
      <span className="sr-only">Add tape</span>
    </button>
  );
}
