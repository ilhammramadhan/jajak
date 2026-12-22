import type { ReactNode } from 'react';

const ink = '#35212e';
const line = { stroke: ink, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const Slice = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g transform={`translate(${String(x)} ${String(y)})`}>
    <circle r={r} fill="#f58a1f" {...line} />
    <circle r={r - 7} fill="#ffd9a0" />
    {[0, 60, 120].map((angle) => (
      <path key={angle} d={`M${String(-(r - 7))} 0H${String(r - 7)}`} stroke="#f58a1f" strokeWidth={3} transform={`rotate(${String(angle)})`} />
    ))}
  </g>
);

const Biscuit = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${String(x)} ${String(y)})`}>
    <circle r={27} fill="#e0a45c" {...line} />
    {[[-10, -9], [9, -11], [0, 3], [-12, 11], [13, 9]].map(([cx, cy]) => (
      <circle key={`${String(cx)},${String(cy)}`} cx={cx} cy={cy} r={3.5} fill={ink} />
    ))}
  </g>
);

const drawings: Record<string, ReactNode> = {
  fruit: (
    <>
      <path d="M22 30C24 78 66 104 116 88C122 86 122 78 115 78C78 80 48 62 38 27C36 20 22 22 22 30Z" fill="#ffe25e" {...line} />
      <path d="M23 29L20 15L32 13L36 25" fill="#8a5a2b" {...line} />
      <Slice x={134} y={42} r={29} />
      <Slice x={172} y={76} r={23} />
    </>
  ),
  fried: (
    <>
      <rect x={18} y={40} width={62} height={44} rx={9} fill="#d98324" transform="rotate(-12 49 62)" {...line} />
      <path d="M36 58L44 55M52 68L62 64M40 74L47 72" {...line} />
      <path d="M92 92L118 24C121 17 129 17 132 24L160 90C162 96 158 100 152 100H98C93 100 90 97 92 92Z" fill="#e89a3c" {...line} />
      <path d="M118 56L124 54M130 74L138 72M112 82L119 80" {...line} />
    </>
  ),
  biscuit: (
    <>
      <Biscuit x={46} y={64} />
      <Biscuit x={92} y={42} />
      <path d="M132 62L116 50V84L132 72ZM170 62L186 50V84L170 72Z" fill="#fff" {...line} />
      <circle cx={151} cy={67} r={20} fill="#c2255c" {...line} />
      <path d="M140 58C146 66 146 72 141 81M152 48C160 60 160 74 153 86" stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" />
    </>
  ),
  none: (
    <>
      <path d="M58 52l5 3M84 76l6 -2M112 48l3 5M136 74l6 2" {...line} strokeWidth={5} />
      <path d="M96 58l3 2M70 86l3 -2M150 52l3 1" {...line} strokeWidth={4} />
    </>
  ),
};

export function SnackDrawing({ snack }: { snack: string }) {
  return (
    <svg viewBox={snack === 'fried' ? '8 8 160 102' : '0 0 200 110'} aria-hidden="true">
      {drawings[snack]}
    </svg>
  );
}
