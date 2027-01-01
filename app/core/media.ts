/** What a page needs to show one uploaded picture at the right size. */
export interface MediaRef {
  id: string;
  ext: string;
  widths: number[];
  w: number;
  h: number;
  alt: string;
}

export const MEDIA_FILE = /^([rd][a-z0-9]{15})-(\d{2,4})\.(webp|jpg|png)$/;

export const mediaUrl = (ref: MediaRef, width?: number): string => {
  const widths = [...ref.widths].sort((a, b) => a - b);
  const best = width ? (widths.find((candidate) => candidate >= width) ?? widths[widths.length - 1]) : widths[widths.length - 1];
  return `/media/${ref.id}-${best}.${ref.ext}`;
};

export const mediaSrcSet = (ref: MediaRef): string =>
  [...ref.widths].sort((a, b) => a - b).map((width) => `/media/${ref.id}-${width}.${ref.ext} ${width}w`).join(", ");
