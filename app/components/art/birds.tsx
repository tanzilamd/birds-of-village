import type { ReactNode } from "react";

/**
 * Original drawings used as the site's signature: birds looking out of the painted clay nest pots that
 * fill the Birds of Village aviary. Everything is inline SVG, a few hundred bytes each, no image requests.
 */
export type BirdKind = "budgie" | "cockatiel" | "lovebird" | "finch" | "dove" | "parakeet";
export const BIRD_KINDS: readonly BirdKind[] = ["budgie", "cockatiel", "lovebird", "finch", "dove", "parakeet"];
export const isBird = (value: string): value is BirdKind => BIRD_KINDS.includes(value as BirdKind);

const INK = "#1d2420";

const Eyes = ({ x = 17, y = -4, r = 4.6, ring, iris }: { x?: number; y?: number; r?: number; ring?: string; iris?: string }) => (
  <>
    {[-x, x].map((cx) => (
      <g key={cx}>
        {ring && <circle cx={cx} cy={y} r={r + 3.4} fill={ring} />}
        {iris && <circle cx={cx} cy={y} r={r + 1.4} fill={iris} />}
        <circle cx={cx} cy={y} r={r} fill={INK} />
        <circle cx={cx + 1.5} cy={y - 1.7} r={1.4} fill="#fff" />
      </g>
    ))}
  </>
);

/** Every face is drawn around (0, 0) with a head about 30 units in radius. */
const FACES: Record<BirdKind, ReactNode> = {
  budgie: (
    <>
      <path d="M-34 44C-36 14-22 0 0 0s36 14 34 44Z" fill="#58a83c" />
      <circle r="30" fill="#f6d13c" />
      <path d="M-26-15C-18-34 18-34 26-15 20-25 10-29 0-29s-20 4-26 14Z" fill="#4c9a34" />
      <g fill="none" stroke="#2c3a22" strokeWidth="2.2" strokeLinecap="round">
        <path d="M-27-8c2-3 4-5 6-7M27-8c-2-3-4-5-6-7M-29-1c2-2 3-3 5-5M29-1c-2-2-3-3-5-5M-16-24c2-1 4-2 6-2M16-24c-2-1-4-2-6-2" />
      </g>
      <Eyes x={16} y={-5} />
      <path d="M-7 3C-7-3-4-5 0-5s7 2 7 8c-2 2-4 2-7 2s-5 0-7-2Z" fill="#3a78cf" />
      <path d="M-6 6c3-2 9-2 12 0 0 7-3 12-6 14-3-2-6-7-6-14Z" fill="#c9a227" />
      <g fill={INK}>
        <circle cx="-15" cy="19" r="2.8" /><circle cx="-7" cy="25" r="2.8" /><circle cx="7" cy="25" r="2.8" /><circle cx="15" cy="19" r="2.8" />
      </g>
      <path d="M-23 12c3-1 5 0 6 3-3 2-6 1-6-3ZM23 12c-3-1-5 0-6 3 3 2 6 1 6-3Z" fill="#7a5cc4" />
    </>
  ),
  cockatiel: (
    <>
      <path d="M-34 44C-36 14-22 2 0 2s36 12 34 42Z" fill="#8e979b" />
      <path d="M-5-24C-12-42-8-54-1-62c0 12 1 24 4 36ZM2-25C2-42 9-52 18-56 13-44 11-34 10-24Z" fill="#e8c93c" />
      <path d="M-1-25C-3-40 1-52 7-60c-1 12 0 24 2 35Z" fill="#f6dd5c" />
      <circle r="30" fill="#f6dd5c" />
      <path d="M-30-2C-30-20-16-30 0-30s30 10 30 28C24-16 12-20 0-20S-24-16-30-2Z" fill="#efe6b0" />
      <circle cx="-19" cy="9" r="7.6" fill="#ee7c31" /><circle cx="19" cy="9" r="7.6" fill="#ee7c31" />
      <Eyes x={15} y={-6} />
      <path d="M-7 1C-6-4 6-4 7 1c1 9-3 16-7 18C-4 17-8 10-7 1Z" fill="#6c6f73" />
      <path d="M-3 2c2-2 4-2 6 0" stroke="#4a4d50" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </>
  ),
  lovebird: (
    <>
      <path d="M-34 44C-36 14-22 0 0 0s36 14 34 44Z" fill="#3f9a48" />
      <path d="M-30 20C-22 36 22 36 30 20c2 8 2 14 1 24h-62c-1-10-1-16 1-24Z" fill="#f3a63a" />
      <circle r="30" fill="#ef6a35" />
      <path d="M-28-12C-20-34 20-34 28-12 18-20 9-23 0-23s-18 3-28 11Z" fill="#d94f27" />
      <Eyes x={16} y={-5} ring="#fff" />
      <path d="M-9 2C-7-5 7-5 9 2c1 10-4 18-9 20C-5 20-10 12-9 2Z" fill="#f7e3cf" />
      <path d="M-9 2C-7-5 7-5 9 2 5 5-5 5-9 2Z" fill="#e8b9a0" />
    </>
  ),
  finch: (
    <>
      <path d="M-32 44C-34 16-20 2 0 2s34 14 32 42Z" fill="#f4f0e6" />
      <g stroke="#3b3f3e" strokeWidth="2" strokeLinecap="round"><path d="M-16 28h32M-19 34h38M-20 40h40" /></g>
      <circle r="28" fill="#aab1b4" />
      <circle cx="-19" cy="8" r="8.5" fill="#dd7a2f" /><circle cx="19" cy="8" r="8.5" fill="#dd7a2f" />
      <path d="M-13 0c0 6-1 11-3 16M13 0c0 6 1 11 3 16" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <Eyes x={14} y={-6} r={4.2} />
      <path d="M-10 0C-6-6 6-6 10 0 8 9 4 16 0 19-4 16-8 9-10 0Z" fill="#e2452c" />
      <path d="M-9 2c6 3 12 3 18 0" stroke="#b22f1b" strokeWidth="1.8" fill="none" />
    </>
  ),
  dove: (
    <>
      <path d="M-35 44C-37 16-22 2 0 2s37 14 35 42Z" fill="#93a4ae" />
      <g fill="#fff"><circle cx="-24" cy="34" r="2" /><circle cx="-16" cy="39" r="2" /><circle cx="24" cy="34" r="2" /><circle cx="16" cy="39" r="2" /><circle cx="-29" cy="41" r="2" /><circle cx="29" cy="41" r="2" /></g>
      <circle r="28" fill="#b3c1ca" />
      <path d="M-26-8C-18-31 18-31 26-8 18-16 9-19 0-19S-18-16-26-8Z" fill="#c5d0d7" />
      <Eyes x={15} y={-4} r={4.2} ring="#dd4b2e" />
      <path d="M-5 4c2-3 8-3 10 0 0 7-2 13-5 17C-3 17-5 11-5 4Z" fill="#5a5f63" />
      <path d="M-6 4c2-4 10-4 12 0-4 2-8 2-12 0Z" fill="#8f979b" />
    </>
  ),
  parakeet: (
    <>
      <path d="M-34 44C-36 16-22 4 0 4s36 12 34 40Z" fill="#54a03a" />
      <circle r="30" fill="#6fba47" />
      <path d="M-28 11C-20 30 20 30 28 11c1 5 0 9-2 13C18 33 9 36 0 36s-18-3-26-12c-2-4-3-8-2-13Z" fill="#e58aa0" />
      <path d="M-27 10C-18 25 18 25 27 10c0 4-1 7-3 10C16 28 8 30 0 30s-16-2-24-10c-2-3-3-6-3-10Z" fill={INK} />
      <Eyes x={16} y={-6} r={4} iris="#f3e4a6" />
      <path d="M-11 0C-8-9 8-9 11 0c1 12-5 20-11 23C-6 20-12 12-11 0Z" fill="#d6332a" />
      <path d="M-11 0C-8-9 8-9 11 0 6 4-6 4-11 0Z" fill="#ec5a45" />
    </>
  ),
};

/** The bare drawing around (0, 0), for placing inside another picture. */
export const BirdShape = ({ kind }: { kind: BirdKind }) => <>{FACES[kind]}</>;

/** A round portrait, used in filters and small lists. Decorative: the name always stands next to it. */
export function BirdFace({ kind, className }: { kind: BirdKind; className?: string }) {
  return (
    <svg viewBox="-46 -64 92 108" className={className} aria-hidden="true" focusable="false">
      {FACES[kind]}
    </svg>
  );
}

/** Body and rim colours sampled from the painted pots in the channel's own aviary picture. */
export const POT_TONES = {
  sky: ["#2f86c1", "#f2b632"], marigold: ["#efab2a", "#d9562f"], coral: ["#dd5f38", "#f4c64b"], leaf: ["#4d9a55", "#f0dfa8"], rose: ["#d46a80", "#3f8fc4"], teal: ["#2a9384", "#ef7f45"],
} as const;
export type PotTone = keyof typeof POT_TONES;
export const POT_ORDER: readonly PotTone[] = ["sky", "marigold", "coral", "leaf", "rose", "teal"];

/** The bird sits inside the pot and leans out when its parent link is hovered, focused or pressed. */
export function NestPot({ tone, bird, className }: { tone: PotTone; bird?: BirdKind; className?: string }) {
  const [body, rim] = POT_TONES[tone];
  const id = `pot-${tone}-${bird ?? "empty"}`;
  return (
    <svg viewBox="0 0 170 160" className={className} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={id}><path d="M0-40H170V82H126A41 41 0 0 1 44 82H0Z" /></clipPath>
      </defs>
      <ellipse cx="85" cy="152" rx="58" ry="6" fill="#0b1f17" opacity=".28" />
      <path d="M85 8c50 0 78 34 78 74 0 42-32 70-78 70S7 124 7 82C7 42 35 8 85 8Z" fill={body} />
      <path d="M85 152c-46 0-78-28-78-70 0-6 .6-12 2-18 4 38 34 62 78 62s72-22 76-60c-.2 0 0 10 0 16 0 42-32 70-78 70Z" fill="#0b1f17" opacity=".16" />
      <path d="M30 46C40 28 56 19 74 17" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".32" fill="none" />
      <g fill={rim} opacity=".92">
        {[[24, 66], [20, 88], [27, 110], [146, 66], [150, 88], [143, 110], [42, 129], [128, 129]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4.2" />)}
      </g>
      <circle cx="85" cy="82" r="50" fill={rim} />
      <circle cx="85" cy="82" r="50" fill="none" stroke="#0b1f17" strokeOpacity=".14" strokeWidth="3" />
      <circle cx="85" cy="82" r="41" fill="#2b1a10" />
      <path d="M52 66a36 36 0 0 1 66 0" stroke="#000" strokeOpacity=".35" strokeWidth="6" fill="none" strokeLinecap="round" />
      {bird && (
        <g clipPath={`url(#${id})`}>
          <g className="pot-bird"><g transform="translate(85 84)">{FACES[bird]}</g></g>
        </g>
      )}
    </svg>
  );
}
