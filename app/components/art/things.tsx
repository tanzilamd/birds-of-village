import type { ReactNode } from "react";
import { BirdShape, isBird, NestPot } from "./birds";

/** Drawn stand-ins for products that have no photo yet. The owner's own photo always replaces them. */
export type ThingKind = "seed" | "soft" | "spoon" | "mineral" | "pot" | "nest" | "cage" | "combo";
export const THING_KINDS: readonly ThingKind[] = ["seed", "soft", "spoon", "mineral", "pot", "nest", "cage", "combo"];
export const THING_LABEL: Record<ThingKind, string> = { seed: "দানার বস্তা", soft: "সফট ফুডের বাটি", spoon: "ফিডিং চামচ", mineral: "মিনারেল ব্লক", pot: "হাঁড়ি", nest: "বাসা", cage: "খাঁচা", combo: "প্যাকেজ" };

const grains = (points: Array<[number, number, number, string]>) =>
  points.map(([x, y, turn, fill]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="5.6" ry="3.4" transform={`rotate(${turn} ${x} ${y})`} fill={fill} />);

const HEAP: Array<[number, number, number, string]> = [
  [72, 70, 10, "#f3cf72"], [84, 64, -20, "#e2a93b"], [96, 62, 30, "#f8e3a6"], [108, 66, 0, "#c98a2b"], [120, 71, -30, "#f3cf72"], [66, 78, 40, "#c98a2b"], [79, 77, -8, "#f8e3a6"], [92, 74, 16, "#8d5a24"],
  [104, 77, -24, "#f3cf72"], [116, 80, 12, "#f8e3a6"], [128, 79, 36, "#e2a93b"], [88, 85, 34, "#f3cf72"], [100, 87, -6, "#e2a93b"],
];

const THINGS: Record<ThingKind, { tint: string; art: ReactNode }> = {
  seed: {
    tint: "#f8edcf",
    art: (
      <>
        <path d="M52 76c-10 26-14 52-8 78 1 6 5 9 11 9h82c6 0 10-3 11-9 6-26 2-52-8-78Z" fill="#c9a877" />
        <path d="M52 76c-10 26-14 52-8 78 1 6 5 9 11 9h20c-14-26-16-58-8-87Z" fill="#b8935e" />
        <path d="M48 80c0-12 22-20 48-20s48 8 48 20-22 18-48 18-48-6-48-18Z" fill="#e6cf9f" />
        <ellipse cx="96" cy="77" rx="40" ry="12" fill="#a9803f" />
        {grains(HEAP)}
        <path d="M70 128c18 7 36 7 54 0M74 140c15 5 29 5 44 0" stroke="#9c7a48" strokeWidth="3" strokeLinecap="round" strokeDasharray="7 7" fill="none" />
        {grains([[30, 160, 20, "#e2a93b"], [162, 158, -30, "#c98a2b"], [172, 164, 14, "#e2a93b"]])}
      </>
    ),
  },
  soft: {
    tint: "#e6f1e2",
    art: (
      <>
        <path d="M46 92c4-26 26-40 50-40s46 14 50 40Z" fill="#f3d99a" />
        <g fill="#e9bd57"><circle cx="78" cy="74" r="7" /><circle cx="112" cy="70" r="8" /><circle cx="96" cy="84" r="6" /></g>
        <g fill="#5fa84f"><rect x="66" y="82" width="12" height="7" rx="2" transform="rotate(-18 72 85)" /><rect x="118" y="80" width="12" height="7" rx="2" transform="rotate(24 124 83)" /><rect x="90" y="62" width="11" height="6" rx="2" transform="rotate(10 95 65)" /></g>
        <g fill="#e1713a"><rect x="104" y="84" width="10" height="7" rx="2" transform="rotate(-10 109 87)" /><rect x="82" y="60" width="9" height="6" rx="2" /></g>
        <path d="M34 92h124c0 36-24 62-62 62s-62-26-62-62Z" fill="#2a9384" />
        <path d="M34 92h124c0 5-.4 9-1.300 13H35.300C34.400 101 34 97 34 92Z" fill="#f4c64b" />
        <path d="M72 154h48v7H72Z" fill="#1f7267" />
      </>
    ),
  },
  spoon: {
    tint: "#fbe9de",
    art: (
      <>
        <rect x="58" y="58" width="62" height="100" rx="12" fill="#fff" />
        <rect x="58" y="58" width="62" height="100" rx="12" fill="#f2b632" opacity=".18" />
        <rect x="64" y="44" width="50" height="18" rx="5" fill="#2f86c1" />
        <path d="M58 92h62v40H58Z" fill="#dd5f38" />
        <g transform="translate(89 113) scale(.44)"><BirdShape kind="budgie" /></g>
        <path d="M132 62c12 0 18 12 18 24s-8 20-14 21l2 48c0 7-12 7-12 0l2-48c-6-1-14-9-14-21s6-24 18-24Z" fill="#b9c3c6" />
        <path d="M132 70c7 0 11 8 11 16s-5 14-11 14-11-6-11-14 4-16 11-16Z" fill="#f3d99a" />
      </>
    ),
  },
  mineral: {
    tint: "#e3eef5",
    art: (
      <>
        <path d="m96 48 48 22v56l-48 24-48-24V70Z" fill="#dfe6e8" />
        <path d="m96 94 48-24v56l-48 24Z" fill="#b8c5ca" /><path d="M96 94 48 70v56l48 24Z" fill="#ccd6da" />
        <g fill="#dd5f38"><circle cx="70" cy="104" r="4" /><circle cx="82" cy="122" r="3" /><circle cx="62" cy="122" r="3.500" /><circle cx="114" cy="112" r="3.500" /><circle cx="128" cy="96" r="4" /><circle cx="124" cy="122" r="3" /></g>
        <path d="M96 48V30M88 30h16" stroke="#6b7a80" strokeWidth="5" strokeLinecap="round" />
        {grains([[40, 160, 12, "#a4b3b9"], [56, 164, -20, "#8d9ca2"], [150, 160, 30, "#a4b3b9"]])}
      </>
    ),
  },
  pot: { tint: "#fbe9de", art: <svg x="22" y="22" width="150" height="141" viewBox="0 0 170 160"><NestPot tone="sky" /></svg> },
  nest: {
    tint: "#f8edcf",
    art: (
      <>
        <path d="M34 104c0 32 26 52 62 52s62-20 62-52Z" fill="#a9803f" />
        <ellipse cx="96" cy="104" rx="62" ry="18" fill="#c9a05a" /><ellipse cx="96" cy="103" rx="46" ry="11" fill="#6f4d20" />
        <g fill="#fbf6e6"><ellipse cx="82" cy="99" rx="11" ry="8.500" /><ellipse cx="104" cy="98" rx="11" ry="8.500" transform="rotate(12 104 98)" /><ellipse cx="94" cy="104" rx="11" ry="8" /></g>
        <g stroke="#7d5a28" strokeWidth="3" strokeLinecap="round" fill="none"><path d="M42 120c30 14 78 14 108 0M50 134c26 12 66 12 92 0M64 147c18 6 46 6 64 0" /></g>
        <g stroke="#c9a05a" strokeWidth="3.500" strokeLinecap="round" fill="none"><path d="M38 100 20 88M44 112l-22 6M154 100l18-14M150 114l20 4M70 88l-8-14M124 87l10-14" /></g>
      </>
    ),
  },
  cage: {
    tint: "#e6f1e2",
    art: (
      <>
        <path d="M96 40v-14" stroke="#1b4d3a" strokeWidth="5" strokeLinecap="round" /><circle cx="96" cy="22" r="6" fill="none" stroke="#1b4d3a" strokeWidth="4" />
        <path d="M48 150V88c0-28 20-48 48-48s48 20 48 48v62Z" fill="#fff" />
        <g stroke="#1b4d3a" strokeWidth="3.500" fill="none"><path d="M48 150V88c0-28 20-48 48-48s48 20 48 48v62M64 150V60M80 150V44M96 150V40M112 150V44M128 150V60M48 96h96" /></g>
        <rect x="40" y="148" width="112" height="14" rx="5" fill="#dd5f38" />
        <path d="M58 124h76" stroke="#a9803f" strokeWidth="6" strokeLinecap="round" />
        <g transform="translate(96 100) scale(.6)"><BirdShape kind="budgie" /></g>
      </>
    ),
  },
  combo: {
    tint: "#e3eef5",
    art: (
      <>
        <path d="M44 84h104v74H44Z" fill="#c9a877" /><path d="M44 84h104v14H44Z" fill="#b8935e" /><path d="M88 84h16v74H88Z" fill="#f2b632" />
        <path d="M36 84 52 62h88l16 22Z" fill="#dcc08f" /><path d="M88 84V62h16v22Z" fill="#dfa21f" />
        <svg x="50" y="30" width="44" height="44" viewBox="0 0 170 160"><NestPot tone="coral" /></svg>
        <svg x="100" y="32" width="42" height="42" viewBox="0 0 170 160"><NestPot tone="teal" /></svg>
        <path d="M44 84h104v20H44Z" fill="#c9a877" /><path d="M88 84h16v20H88Z" fill="#f2b632" />
      </>
    ),
  },
};

/** Shows a bird for species, a thing for everything else, on its own tint. */
export function ThingArt({ kind, className }: { kind: string; className?: string }) {
  if (isBird(kind)) {
    return (
      <svg viewBox="0 0 192 192" className={className} aria-hidden="true" focusable="false">
        <rect width="192" height="192" fill="#e6f1e2" />
        <g transform="translate(96 123) scale(1.6)"><BirdShape kind={kind} /></g>
      </svg>
    );
  }
  const thing = THINGS[(THING_KINDS as readonly string[]).includes(kind) ? (kind as ThingKind) : "seed"];
  return (
    <svg viewBox="0 0 192 192" className={className} aria-hidden="true" focusable="false">
      <rect width="192" height="192" fill={thing.tint} />
      {thing.art}
    </svg>
  );
}
