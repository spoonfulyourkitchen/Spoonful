import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconBars(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 7h10M4 12h16M4 17h8" />
    </Svg>
  );
}
export function IconChef(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M8 13c-2-1-3-3-2-5 2-1 4 0 5 1 1-1 3-2 5-1 1 2 0 4-2 5" />
      <path d="M8 13v3h8v-3" />
      <path d="M9 21h6M10 16v5M14 16v5" />
    </Svg>
  );
}
export function IconChat(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 6h14v10H8l-3 3V6z" />
    </Svg>
  );
}
export function IconBookmark(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M7 4h10v16l-5-3-5 3V4z" />
    </Svg>
  );
}
export function IconFlame(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3c2 4-2 5-1 9 3-1 6-4 6-8 4 4 3 11-1 14a6 6 0 0 1-10-4c0-4 4-7 6-11z" />
    </Svg>
  );
}
export function IconPeople(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 19c1-3 3-5 6-5s5 2 6 5" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16 19c.4-2 1.6-3.4 3.6-4" />
    </Svg>
  );
}
export function IconCart(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="9" cy="20" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="20" r="1.2" fill="currentColor" stroke="none" />
      <path d="M3 4h2l2.4 11h11L21 8H7" />
    </Svg>
  );
}
export function IconHouse(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 11 12 4l8 7v9H4v-9z" />
      <path d="M9 20v-6h6v6" />
    </Svg>
  );
}
export function IconSearch(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-3.5-3.5" />
    </Svg>
  );
}
export function IconSliders(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 7h16M4 17h16M10 4v6M16 14v6" />
    </Svg>
  );
}
export function IconMenu(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 7h14M5 12h14M5 17h14" />
    </Svg>
  );
}
export function IconSend(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4 12 20 4l-6 16-2-7-8-1z" />
    </Svg>
  );
}
export function IconSpark(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3v4M12 17v4M4 12h4M16 12h4M7 7l2.2 2.2M15 15l2.2 2.2M17 7l-2.2 2.2M9 15l-2.2 2.2" />
    </Svg>
  );
}
export function IconClock(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5l3 2" />
    </Svg>
  );
}
export function IconPlus(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}
export function IconQr(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 5h6v6H5zM13 5h6v6h-6zM5 13h6v6H5z" />
      <path d="M15 15h2v2h-2zM19 15v4h-4" />
    </Svg>
  );
}
export function IconShare(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="6" cy="12" r="2" />
      <circle cx="18" cy="6" r="2" />
      <circle cx="18" cy="18" r="2" />
      <path d="M8 11l8-4M8 13l8 4" />
    </Svg>
  );
}
export function IconBell(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 16V10a6 6 0 1 1 12 0v6l2 2H4l2-2z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </Svg>
  );
}
export function IconHeart(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 19s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z" />
    </Svg>
  );
}
export function IconChevron(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 9l6 6 6-6" />
    </Svg>
  );
}
export function IconArrowLeft(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M15 5 8 12l7 7" />
    </Svg>
  );
}
export function IconArrowRight(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9 5l7 7-7 7" />
    </Svg>
  );
}
export function IconCalc(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 12h2M12 12h2M16 12h0M8 16h2M12 16h2M16 16h0" />
    </Svg>
  );
}
export function IconClose(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}
