/**
 * The "Developed by Said Rustamov" line at the bottom of the panel. It must be readable at every
 * panel size, so its font size (and whether it uses one or two lines) is worked out from the space
 * it gets. The name itself is never split.
 */
export const CREDIT_TEXT = 'Developed by Said Rustamov';
export const CREDIT_LINES = ['Developed by', 'Said Rustamov'] as const;

/** Largest and smallest font size (px). */
export const MAX_FONT = 14;
export const MIN_FONT = 6;
/** Below this, two lines are used if they allow a bigger font. */
const COMFORTABLE_FONT = 11;
const LINE_HEIGHT = 1.25;
/** Space around the text (px), left + right and top + bottom. */
export const PAD_X = 8;
export const PAD_Y = 6;
/** Height of the one-line credit when there is plenty of room (px). */
export const NORMAL_HEIGHT = 28;

/** Width (px) of `text` at font size 1 px; the real width is this × the font size. */
export type Measure = (text: string) => number;

export interface CreditFit {
  lines: 1 | 2;
  fontSize: number;
  /** Height of the credit bar (px). */
  height: number;
}

function round(n: number) {
  return Math.floor(n * 2) / 2;
}

/** Picks the font size and number of lines so the whole credit fits in width × height. */
export function fitCredit(width: number, height: number, measure: Measure): CreditFit {
  const availW = Math.max(1, width - PAD_X);
  const availH = Math.max(1, height - PAD_Y);
  const oneLine = availW / measure(CREDIT_TEXT);
  const twoLines = availW / Math.max(...CREDIT_LINES.map(measure));

  // the font that fits the width, then also the height
  const sizeFor = (lines: number, byWidth: number) =>
    Math.max(MIN_FONT, Math.min(MAX_FONT, round(byWidth), round(availH / (lines * LINE_HEIGHT))));

  const one = sizeFor(1, oneLine);
  const two = sizeFor(2, twoLines);
  const lines: 1 | 2 = one < COMFORTABLE_FONT && two > one ? 2 : 1;
  const fontSize = lines === 1 ? one : two;
  const textHeight = Math.ceil(lines * fontSize * LINE_HEIGHT) + PAD_Y;
  return {
    lines,
    fontSize,
    height: lines === 1 && fontSize === MAX_FONT ? Math.max(NORMAL_HEIGHT, textHeight) : textHeight,
  };
}

let canvas: HTMLCanvasElement | undefined;

/** Measures text with the browser (a canvas), in the given CSS font family and weight. */
export function canvasMeasure(fontFamily: string, fontWeight: number | string): Measure {
  canvas = canvas ?? document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  return (text) => {
    if (!ctx) {
      return text.length * 0.6;
    }
    ctx.font = `${fontWeight} 100px ${fontFamily}`;
    const w = ctx.measureText(text).width / 100;
    // a little extra, so rounding in the browser never cuts the last letter
    return w > 0 ? w * 1.04 : text.length * 0.6;
  };
}
