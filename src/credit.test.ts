import { CREDIT_LINES, CREDIT_TEXT, fitCredit, MAX_FONT, MIN_FONT, NORMAL_HEIGHT, PAD_X } from './credit';

// About like the real font: 0.55 × font size per letter.
const measure = (text: string) => text.length * 0.55;
const widthAt = (text: string, size: number) => measure(text) * size;

describe('fitCredit', () => {
  it('is the full name, spelled normally', () => {
    expect(CREDIT_TEXT).toBe('Developed by Said Rustamov');
    expect(CREDIT_LINES.join(' ')).toBe(CREDIT_TEXT);
  });

  it('uses one line at the normal size when there is room', () => {
    expect(fitCredit(600, 400, measure)).toEqual({ lines: 1, fontSize: MAX_FONT, height: NORMAL_HEIGHT });
  });

  it('always fits the width and the height, from tiny to huge panels', () => {
    for (const width of [40, 60, 80, 100, 120, 160, 200, 260, 400, 1200]) {
      for (const height of [24, 30, 40, 60, 100, 300, 1000]) {
        const fit = fitCredit(width, height, measure);
        const widest =
          fit.lines === 1
            ? widthAt(CREDIT_TEXT, fit.fontSize)
            : Math.max(...CREDIT_LINES.map((l) => widthAt(l, fit.fontSize)));
        if (fit.fontSize > MIN_FONT) {
          expect(widest).toBeLessThanOrEqual(width - PAD_X + 0.01);
          expect(fit.height).toBeLessThanOrEqual(Math.max(height, NORMAL_HEIGHT));
        }
        expect(fit.fontSize).toBeGreaterThanOrEqual(MIN_FONT);
        expect(fit.fontSize).toBeLessThanOrEqual(MAX_FONT);
      }
    }
  });

  it('uses two lines in narrow panels when that gives bigger letters', () => {
    const fit = fitCredit(100, 300, measure);
    expect(fit.lines).toBe(2);
    expect(fit.fontSize).toBeGreaterThan(fitCredit(100, 20, measure).fontSize);
  });

  it('shrinks the letters in very short panels instead of being cut off', () => {
    const fit = fitCredit(600, 22, measure);
    expect(fit.lines).toBe(1);
    expect(fit.height).toBeLessThanOrEqual(22);
  });
});
