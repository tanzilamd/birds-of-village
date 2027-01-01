import type { MediaRef } from "~/core/media";

/** Selects a media row as compact JSON. Use with a LEFT JOIN on the media table. */
export const mediaJson = (alias: string): string =>
  `CASE WHEN ${alias}.id IS NULL THEN NULL ELSE json_object('id', ${alias}.id, 'ext', ${alias}.ext, 'widths', json(${alias}.widths), 'w', ${alias}.width, 'h', ${alias}.height, 'alt', ${alias}.alt) END`;

export function parseMedia(json: string | null | undefined): MediaRef | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as MediaRef;
  } catch {
    return null;
  }
}
