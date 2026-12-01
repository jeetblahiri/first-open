/// <reference types="vite/client" />
import 'react';

// MathML Core elements (rendered natively by Chrome, Safari and Firefox).
type MathProps = React.HTMLAttributes<HTMLElement> & { display?: 'block' | 'inline'; width?: string; [k: string]: unknown };
declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      math: MathProps; mrow: MathProps; mi: MathProps; mo: MathProps; mn: MathProps; ms: MathProps; mtext: MathProps; mspace: MathProps;
      msub: MathProps; msup: MathProps; msubsup: MathProps; mover: MathProps; munder: MathProps; munderover: MathProps;
      mfrac: MathProps; msqrt: MathProps; mroot: MathProps; mtable: MathProps; mtr: MathProps; mtd: MathProps;
    }
  }
}
