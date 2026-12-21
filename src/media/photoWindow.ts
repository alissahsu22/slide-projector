import type { Photo } from '../types/collection';
import { loadPhoto } from './photoCache';

export const PRELOAD_BEHIND = 2;
export const PRELOAD_AHEAD = 5;

export function windowRange(
  length: number,
  index: number,
): { start: number; end: number } {
  return {
    start: Math.max(0, index - PRELOAD_BEHIND),
    end: Math.min(length - 1, index + PRELOAD_AHEAD),
  };
}

/** Full-res slides around the playhead, plus every film-window image. */
export function keepPhotoSrcs(photos: Photo[], index: number): Set<string> {
  const keep = new Set<string>();
  const { start, end } = windowRange(photos.length, index);
  for (let i = start; i <= end; i++) {
    const src = photos[i]?.src;
    if (src) keep.add(src);
  }
  for (const photo of photos) {
    const film = photo.thumbSrc ?? photo.src;
    if (film) keep.add(film);
  }
  return keep;
}

/** Slides fetched before anything else when a tape starts: this one and the next two. */
export const PRELOAD_FIRST = 3;

/**
 * The playhead's slide and the next two load first, so the opening memories
 * aren't sharing the connection with the rest; the remainder of the window
 * follows once those have landed.
 */
export function preloadPhotoWindow(photos: Photo[], index: number): Set<string> {
  const keep = keepPhotoSrcs(photos, index);
  const { start, end } = windowRange(photos.length, index);
  const first: string[] = [];
  const rest: string[] = [];
  for (let i = start; i <= end; i++) {
    const src = photos[i]?.src;
    if (!src) continue;
    (i >= index && i < index + PRELOAD_FIRST ? first : rest).push(src);
  }
  const load = (src: string) => loadPhoto(src).catch(() => undefined);
  void Promise.all(first.map(load)).then(() => {
    for (const src of rest) void load(src);
  });
  return keep;
}
