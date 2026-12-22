import type { ReactNode } from 'react';

export type AgeGroup = 'baby' | 'toddler' | 'preschool' | 'school';

const hair = '#35212e';
const Eyes = ({ y }: { y: number }) => (
  <g fill={hair}>
    <circle cx="95" cy={y} r="4" />
    <circle cx="125" cy={y} r="4" />
  </g>
);

const faces: Record<AgeGroup, ReactNode> = {
  baby: (
    <>
      <path d="M50 168c0-34 26-48 60-48s60 14 60 48" fill="#fff" />
      <circle cx="110" cy="84" r="46" fill="#e8aa7e" />
      <circle cx="64" cy="88" r="9" fill="#e8aa7e" />
      <circle cx="156" cy="88" r="9" fill="#e8aa7e" />
      <path d="M104 40c-2-12 14-14 12-3" fill="none" stroke={hair} strokeWidth="5" strokeLinecap="round" />
      <Eyes y={86} />
      <rect x="99" y="98" width="22" height="13" rx="6.5" fill="#e5406f" />
      <circle cx="110" cy="104" r="3" fill="#fff" />
    </>
  ),
  toddler: (
    <>
      <path d="M54 168c0-30 22-44 56-44s56 14 56 44" fill="#3d8f79" />
      <circle cx="78" cy="38" r="15" fill={hair} />
      <circle cx="142" cy="38" r="15" fill={hair} />
      <circle cx="110" cy="80" r="43" fill="#c98a5e" />
      <path d="M67 78c0-58 86-58 86 0-10-18-26-24-43-24s-33 6-43 24z" fill={hair} />
      <Eyes y={86} />
      <path d="M98 99q12 11 24 0" fill="none" stroke={hair} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  preschool: (
    <>
      <path d="M52 168c0-32 22-48 58-48s58 16 58 48" fill="#ff8a5c" />
      <circle cx="110" cy="74" r="42" fill="#dc9d70" />
      <path d="M66 74c-4-60 90-62 88 0-6-10-10-18-14-24-20 10-48 10-60 4-6 6-10 12-14 20z" fill={hair} />
      <Eyes y={80} />
      <path d="M98 93q12 14 24 0z" fill="#fff" stroke={hair} strokeWidth="3" strokeLinejoin="round" />
    </>
  ),
  school: (
    <>
      <path d="M64 122V66c0-60 92-60 92 0v56z" fill={hair} />
      <path d="M48 168c0-34 24-50 62-50s62 16 62 50" fill="#fff" />
      <path d="M92 119l18 18 18-18v49H92z" fill="#d6304f" />
      <circle cx="110" cy="72" r="39" fill="#c98a5e" />
      <path d="M71 68c4-36 74-38 78 0-22-2-40-10-48-20-6 10-16 18-30 20z" fill={hair} />
      <Eyes y={78} />
      <path d="M99 91q11 9 22 0" fill="none" stroke={hair} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
};

export function ChildFace({ age }: { age: AgeGroup }) {
  return (
    <svg viewBox="0 0 220 168" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {faces[age]}
    </svg>
  );
}
