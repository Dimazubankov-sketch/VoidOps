import { useId } from "react";
export function MailGlyph({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg className={className} role="img" aria-label="VoidOps" viewBox="186 313 882 628">
      <defs>
        <clipPath id={id}>
          <path d="M187 461 C187 333 333 267 443 352 L638 506 L813 354 C912 268 1067 332 1067 460 V798 C1067 875 1001 940 921 940 H333 C254 940 187 875 187 798 Z" />
        </clipPath>
      </defs>
      <image href="/voidops.png" width="1254" height="1254" clipPath={"url(#" + id + ")"} />
    </svg>
  );
}
export function Avatar({ name, size }: { name: string; size: number; userId?: string; version?: number }) {
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
  const tone = [258, 207, 167, 329, 25, 232][name.charCodeAt(0) % 6];
  return (
    <span
      style={{ width: size, height: size, background: "hsl(" + tone + " 75% 93%)", color: "hsl(" + tone + " 52% 39%)" }}
      className="grid shrink-0 place-items-center rounded-full text-sm font-semibold"
    >
      {letters}
    </span>
  );
}
