import { publicUrl } from '../lib/publicUrl';

/** Memories from the built-in tapes that sit in the spilled film's frames. */
const FRAMES = [
  'sf-summer/01',
  'sf-summer/02',
  'summer-nyc/05',
  'grad-trip/03',
  'sf-summer/04',
  'sf-summer/21',
  'summer-nyc/08',
  'grad-trip/02',
  'sf-summer/17',
  'summer-nyc/07',
  'lost-lands/01',
  'sf-summer/12',
];

let images: HTMLImageElement[] | null = null;

/** The thumbnails the crate already uses. Frames stay dark until each arrives. */
export function filmPhotos(onLoad?: () => void): HTMLImageElement[] {
  if (images) return images;
  images = FRAMES.map((name) => {
    const image = new Image();
    if (onLoad) image.addEventListener('load', onLoad);
    image.src = publicUrl(`photos/${name}.thumb.webp`);
    return image;
  });
  return images;
}
