import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { analyseTooth, StepStat } from './analysis';
import { adviceItems, buildReport, pdfSafe, reportFileName, stepTableRows } from './report';
import { reportAdvice } from './components/ExportButton';
import { AiState } from './components/useAiAdvice';

function step(n: number, quit: number, minutes: number | null, started = 20): StepStat {
  const finished = started - quit;
  return {
    tooth: 'maxillary-central-incisor',
    step: n,
    name: `step-${n}`,
    started,
    finished,
    quit,
    left: 0,
    finishRate: finished / started,
    quitRate: quit / started,
    avgMinutes: minutes,
  };
}

// step 5: many quit, step 3: slow
const analysis = analyseTooth(
  [step(1, 1, 10), step(2, 1, 10), step(3, 1, 30), step(4, 1, 10), step(5, 6, 10)],
  'maxillary-central-incisor',
  1.5
);

/** The PDF's text (it is not compressed, so the words are readable in the file). */
function pdfText(input: Parameters<typeof buildReport>[2]): string {
  return buildReport(jsPDF, autoTable as never, input).output();
}

describe('report text helpers', () => {
  it('keeps what the PDF font can draw and replaces the rest', () => {
    expect(pdfSafe('Quit 30% — 1.5× the average · “fine”')).toBe('Quit 30% — 1.5× the average · “fine”');
    expect(pdfSafe('a → b, ≥ 2 ⚠ 🦷')).toBe('a -> b, >= 2 ! ');
  });

  it('splits AI advice into points', () => {
    expect(adviceItems('- One\n- Two')).toEqual(['One', 'Two']);
    expect(adviceItems('1. One\n2) Two\n')).toEqual(['One', 'Two']);
    expect(adviceItems('Just one paragraph.')).toEqual(['Just one paragraph.']);
  });

  it('names the file after the tooth and the date', () => {
    expect(reportFileName('Maxillary central incisor', new Date(2026, 11, 20))).toBe(
      'toothcraft-report-maxillary-central-incisor-2026-12-20.pdf'
    );
    expect(reportFileName('', new Date(2026, 0, 2))).toBe('toothcraft-report-tooth-2026-01-02.pdf');
  });

  it('has one table row per step, with the problem marked', () => {
    const rows = stepTableRows(analysis);
    expect(rows).toHaveLength(5);
    expect(rows[2]).toEqual(['3', 'step-3', '20', '19', '1', '95%', '5%', '30 min', 'Slow']);
    expect(rows[4][8]).toBe('Quits');
    expect(rows[0][8]).toBe('');
  });
});

describe('buildReport', () => {
  const advice = {
    text: '- Split step 5 into two.\n- Add a video → step 3.',
    provider: 'claude' as const,
    model: 'claude-haiku-5-5',
  };

  it('has the steps, the problem steps, the AI advice and the credit', () => {
    const text = pdfText({ analysis, ai: { advice }, range: '1 Dec 2026 - 20 Dec 2026' });
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).toContain('Where students get stuck: Maxillary central incisor');
    expect(text).toContain('Time range: 1 Dec 2026 - 20 Dec 2026');
    expect(text).toContain('2 problem steps of 5');
    expect(text).toContain('Finish rate');
    expect(text).toContain('Step 5: step-5');
    expect(text).toContain('30% of students quit here');
    expect(text).toContain('Split step 5 into two.');
    expect(text).toContain('Add a video -> step 3.');
    expect(text).toContain('Answered by Claude \\(claude-haiku-5-5\\)');
    expect(text).toContain('Developed by Said Rustamov');
    expect(text).toContain('/Author (Said Rustamov)');
  });

  it('says why there is no AI advice, and notes outdated advice', () => {
    expect(pdfText({ analysis, ai: { missing: 'AI advice is turned off' } })).toContain('AI advice is turned off');
    expect(pdfText({ analysis, ai: { advice, outdated: true } })).toContain('the numbers have changed');
  });

  it('puts the credit on every page of a long report', () => {
    const many = analyseTooth(
      Array.from({ length: 70 }, (_, i) => step(i + 1, i % 7 === 0 ? 8 : 1, 10)),
      'maxillary-central-incisor'
    );
    const doc = buildReport(jsPDF, autoTable as never, { analysis: many, ai: { advice } });
    const pages = doc.getNumberOfPages();
    expect(pages).toBeGreaterThan(1);
    expect(doc.output().split('Developed by Said Rustamov').length - 1).toBe(pages);
    expect(doc.output()).toContain(`Page ${pages} of ${pages}`);
  });
});

describe('reportAdvice', () => {
  const ready: AiState = {
    status: 'ready',
    advice: { text: 'x', provider: 'claude', model: 'm' },
    retry: () => {},
  };
  it('uses the advice on screen', () => {
    expect(reportAdvice(ready, true, true).advice?.text).toBe('x');
    expect(reportAdvice({ ...ready, outdated: true }, true, true).outdated).toBe(true);
  });
  it('explains when there is none', () => {
    expect(reportAdvice(ready, false, true).missing).toContain('turned off');
    expect(reportAdvice({ status: 'loading', retry: () => {} }, true, false).missing).toContain('not asked for yet');
    expect(reportAdvice({ status: 'loading', retry: () => {} }, true, true).missing).toContain('still loading');
    expect(reportAdvice({ status: 'error', error: 'Limit reached', retry: () => {} }, true, true).missing).toContain(
      'Limit reached'
    );
  });
});
