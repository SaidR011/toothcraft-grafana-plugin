/**
 * The "Export report" PDF: the chosen tooth's step table, its problem steps and the AI advice that
 * is on screen, with "Developed by Said Rustamov" in the footer of every page.
 *
 * jsPDF is loaded only when the button is clicked (a separate file), so the panel itself stays small.
 */
import type { jsPDF } from 'jspdf';
import { formatMinutes, formatPercent, formatRatio, ToothAnalysis } from './analysis';
import { Advice, providerName } from './ai';
import { CREDIT_TEXT } from './credit';

/** What the AI section shows right now, as far as the report is concerned. */
export interface ReportAdvice {
  /** The answer on screen, if there is one. */
  advice?: Advice;
  /** The numbers have changed since this advice was written. */
  outdated?: boolean;
  /** Why there is no advice (shown instead of it). */
  missing?: string;
}

export interface ReportInput {
  analysis: ToothAnalysis;
  ai: ReportAdvice;
  /** The dashboard's time range, already as text (e.g. "1 Dec 2026 - 20 Dec 2026"). */
  range?: string;
  /** When the report is made (default: now). */
  createdAt?: Date;
}

/* ---------------------------------------------------------------------------
 * Text helpers (plain functions, tested in report.test.ts)
 * ------------------------------------------------------------------------- */

// The PDF's built-in font (Helvetica) only has the characters of Windows-1252.
const CP1252_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const REPLACEMENTS: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '≥': '>=',
  '≤': '<=',
  '≈': '~',
  '−': '-',
  '‑': '-',
  '✓': 'OK',
  '⚠': '!',
  '\u00a0': ' ',
};

/** Replaces characters the PDF font can't draw (arrows, emoji, ...) with plain ones, or drops them. */
export function pdfSafe(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === '\n' || ch === '\t' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += ch === '\u00a0' ? ' ' : ch;
    } else if (CP1252_EXTRA.includes(ch)) {
      out += ch;
    } else if (REPLACEMENTS[ch] !== undefined) {
      out += REPLACEMENTS[ch];
    }
  }
  return out;
}

/** The AI's answer as separate points (bullets or paragraphs), like the panel shows it. */
export function adviceItems(text: string): string[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const bullet = /^(-|\*|•|\d+[.)])\s+/;
  const bullets = lines.filter((l) => bullet.test(l));
  return bullets.length >= 2 ? bullets.map((l) => l.replace(bullet, '')) : lines;
}

/** "Maxillary central incisor", 2026-12-20 -> "toothcraft-report-maxillary-central-incisor-2026-12-20.pdf" */
export function reportFileName(tooth: string, date: Date): string {
  const slug =
    tooth
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'tooth';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `toothcraft-report-${slug}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.pdf`;
}

/** One row of the step table. */
export function stepTableRows(analysis: ToothAnalysis): string[][] {
  return analysis.steps.map((s) => [
    String(s.step),
    s.name,
    String(s.started),
    String(s.finished),
    String(s.quit),
    formatPercent(s.finishRate),
    formatPercent(s.quitRate),
    formatMinutes(s.avgMinutes),
    [s.quitProblem && 'Quits', s.timeProblem && 'Slow'].filter(Boolean).join(', '),
  ]);
}

export const STEP_TABLE_HEAD = [
  '#',
  'Step',
  'Started',
  'Finished',
  'Quit',
  'Finish rate',
  'Quit rate',
  'Avg time',
  'Problem',
];

/** A tooth id in a readable form: "maxillary-central-incisor" -> "Maxillary central incisor". */
function toothTitle(tooth: string): string {
  const words = tooth.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formatDateTime(d: Date): string {
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* ---------------------------------------------------------------------------
 * The PDF
 * ------------------------------------------------------------------------- */

const MARGIN = 16; // mm
const TEXT = 30;
const MUTED = 110;
const ORANGE: [number, number, number] = [255, 152, 48];
const ORANGE_LIGHT: [number, number, number] = [255, 236, 214];

/** Builds the report (needs jsPDF and its table add-on, loaded by the caller). */
export function buildReport(
  JsPDF: typeof jsPDF,
  autoTable: (doc: jsPDF, options: Record<string, unknown>) => void,
  { analysis, ai, range, createdAt = new Date() }: ReportInput
): jsPDF {
  // not compressed: the file stays small (a few KB) and its text can be checked by the tests
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: false });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const textW = pageW - 2 * MARGIN;
  const bottom = pageH - MARGIN - 10; // leave room for the footer
  let y = MARGIN;

  doc.setProperties({
    title: pdfSafe(`Toothcraft report: ${toothTitle(analysis.tooth)}`),
    subject: 'Where students get stuck',
    author: 'Said Rustamov',
    creator: 'Toothcraft Analytics panel for Grafana',
  });

  /** Writes wrapped text and moves down; starts a new page when it doesn't fit. */
  const write = (
    text: string,
    opts: { size?: number; bold?: boolean; color?: number; indent?: number; gap?: number } = {}
  ) => {
    const size = opts.size ?? 10;
    const indent = opts.indent ?? 0;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(opts.color ?? TEXT);
    const lines: string[] = doc.splitTextToSize(pdfSafe(text), textW - indent);
    const lineH = size * 0.42;
    for (const line of lines) {
      if (y + lineH > bottom) {
        doc.addPage();
        y = MARGIN;
      }
      doc.text(line, MARGIN + indent, y + lineH * 0.8);
      y += lineH;
    }
    y += opts.gap ?? 1.5;
  };

  const bullet = (text: string, color?: [number, number, number]) => {
    if (y + 5 > bottom) {
      doc.addPage();
      y = MARGIN;
    }
    doc.setFillColor(...(color ?? [MUTED, MUTED, MUTED]));
    doc.circle(MARGIN + 1.5, y + 2.6, 0.8, 'F');
    write(text, { indent: 5, gap: 1.2 });
  };

  const heading = (text: string) => {
    if (y + 14 > bottom) {
      doc.addPage();
      y = MARGIN;
    }
    y += 3;
    write(text, { size: 13, bold: true, gap: 2 });
  };

  // --- title -------------------------------------------------------------
  write('Toothcraft Analytics report', { size: 10, color: MUTED, gap: 0.5 });
  write(`Where students get stuck: ${toothTitle(analysis.tooth)}`, { size: 18, bold: true, gap: 2 });
  write([`Created ${formatDateTime(createdAt)}`, range && `Time range: ${range}`].filter(Boolean).join('   |   '), {
    size: 9,
    color: MUTED,
    gap: 4,
  });

  const problems = analysis.steps.filter((s) => s.isProblem);
  write(
    `${problems.length === 0 ? 'No problem steps' : `${problems.length} problem step${problems.length > 1 ? 's' : ''}`} of ${
      analysis.steps.length
    }. Tooth average per step: quit rate ${formatPercent(analysis.avgQuitRate)}, time ${formatMinutes(
      analysis.avgMinutes
    )}. A step is a problem step when its quit rate or time is at least ${formatRatio(
      analysis.threshold
    )} the tooth's average.`,
    { gap: 3 }
  );

  // --- step table --------------------------------------------------------
  heading('Steps');
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, bottom: MARGIN + 10 },
    head: [STEP_TABLE_HEAD],
    body: stepTableRows(analysis).map((row) => row.map(pdfSafe)),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.6, textColor: TEXT, lineColor: 210, lineWidth: 0.2 },
    headStyles: { fillColor: [45, 52, 64], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      0: { halign: 'right', cellWidth: 8 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
    },
    // problem steps get the same orange as in the panel
    didParseCell: (data: { section: string; row: { index: number }; cell: { styles: Record<string, unknown> } }) => {
      if (data.section === 'body' && analysis.steps[data.row.index]?.isProblem) {
        data.cell.styles.fillColor = ORANGE_LIGHT;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 4;

  // --- problem steps -----------------------------------------------------
  heading('Problem steps');
  if (!problems.length) {
    write('No step is clearly harder than the others for this tooth.');
  }
  for (const s of problems) {
    write(`Step ${s.step}: ${s.name}`, { bold: true, gap: 0.8 });
    for (const reason of s.reasons) {
      bullet(reason, ORANGE);
    }
    y += 1.5;
  }

  // --- AI advice ---------------------------------------------------------
  heading('AI advice');
  if (ai.advice) {
    if (ai.outdated) {
      write('Note: the numbers have changed since this advice was written.', { size: 9, color: MUTED });
    }
    for (const item of adviceItems(ai.advice.text)) {
      bullet(item);
    }
    y += 1;
    write(
      `Answered by ${providerName(ai.advice.provider)} (${ai.advice.model})${
        ai.advice.cached ? ', a saved answer for the same numbers' : ''
      }. Check advice before acting on it.`,
      { size: 8.5, color: MUTED }
    );
  } else {
    write(ai.missing ?? 'No AI advice was available.', { color: MUTED });
  }

  // --- footer on every page ----------------------------------------------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(200);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, pageH - MARGIN - 4, pageW - MARGIN, pageH - MARGIN - 4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(TEXT);
    doc.text(CREDIT_TEXT, pageW / 2, pageH - MARGIN + 1, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(MUTED);
    doc.text(`Page ${p} of ${pages}`, pageW - MARGIN, pageH - MARGIN + 1, { align: 'right' });
  }
  return doc;
}

/** Loads jsPDF, builds the report and downloads it. */
export async function downloadReport(input: ReportInput): Promise<string> {
  const [{ jsPDF: JsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = buildReport(JsPDF, autoTable as never, input);
  const name = reportFileName(input.analysis.tooth, input.createdAt ?? new Date());
  doc.save(name);
  return name;
}
