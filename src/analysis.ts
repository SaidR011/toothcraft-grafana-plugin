/**
 * Finding the steps where students get stuck.
 *
 * Plain functions with no React or network code, so they are easy to test
 * (see analysis.test.ts).
 *
 * HOW A "PROBLEM STEP" IS DECIDED
 * For one tooth we first take the plain average over all of its steps:
 *   - the average quit rate, and
 *   - the average time (minutes) students spend on a step.
 * A step is then a problem step when at least one of these is true:
 *   1. Quit problem: its quit rate is at least `threshold` times the tooth's
 *      average quit rate, AND at least MIN_QUITTERS students quit there
 *      (so one unlucky student in a small group doesn't count).
 *   2. Time problem: students spend at least `threshold` times the tooth's
 *      average time on it.
 * With the default threshold of 1.5, "much higher" means 50% or more above
 * the tooth's average.
 */
import { DataFrame, Field } from '@grafana/data';

export const DEFAULT_THRESHOLD = 1.5;
export const MIN_QUITTERS = 2;

/** One step of one tooth, as the step funnel query returns it. */
export interface StepStat {
  tooth: string;
  step: number;
  name: string;
  started: number;
  finished: number;
  quit: number;
  left: number;
  /** 0..1 */
  finishRate: number;
  /** 0..1 */
  quitRate: number;
  avgMinutes: number | null;
}

export interface StepAnalysis extends StepStat {
  /** quitRate divided by the tooth's average quit rate (null if the average is 0). */
  quitRatio: number | null;
  /** avgMinutes divided by the tooth's average minutes (null if unknown). */
  timeRatio: number | null;
  quitProblem: boolean;
  timeProblem: boolean;
  isProblem: boolean;
  /** Plain-language reasons why this is a problem step (empty if it isn't). */
  reasons: string[];
}

export interface ToothAnalysis {
  tooth: string;
  steps: StepAnalysis[];
  avgQuitRate: number;
  avgMinutes: number | null;
  maxMinutes: number;
  maxQuitRate: number;
  problemCount: number;
  threshold: number;
}

/* ---------------------------------------------------------------------------
 * Reading the data frames
 * ------------------------------------------------------------------------- */

/** "Finish rate", "finish_rate" and "finishRate" all become "finishrate". */
function key(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findField(frame: DataFrame, ...names: string[]): Field | undefined {
  const wanted = names.map(key);
  return frame.fields.find(
    (f) => wanted.includes(key(f.config?.displayName ?? f.name)) || wanted.includes(key(f.name))
  );
}

function numberAt(field: Field | undefined, i: number): number | null {
  if (!field) {
    return null;
  }
  const value = field.values[i];
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** "3. labial-cut" -> "labial-cut" */
function cleanStepName(raw: string): string {
  return raw.replace(/^\s*\d+\s*[.:)-]\s*/, '').trim();
}

/**
 * Reads step rows from the Toothcraft data source's "Step funnel" query
 * (fields Tooth, Step, Step name, Started, Finished, Quit, Left, Finish rate,
 * Quit rate, Avg minutes). The raw API names (step_id, quit_rate, ...) work too.
 */
export function readSteps(frames: DataFrame[]): StepStat[] {
  const steps: StepStat[] = [];
  for (const frame of frames) {
    const tooth = findField(frame, 'tooth');
    const step = findField(frame, 'step');
    const started = findField(frame, 'started');
    if (!tooth || !step || !started) {
      continue;
    }
    const name = findField(frame, 'step_id', 'step name', 'name');
    const finished = findField(frame, 'finished');
    const quit = findField(frame, 'quit');
    const left = findField(frame, 'left');
    const finishRate = findField(frame, 'finish rate', 'finish_rate');
    const quitRate = findField(frame, 'quit rate', 'quit_rate');
    const minutes = findField(frame, 'avg minutes', 'avg_minutes');

    for (let i = 0; i < frame.length; i++) {
      const toothName = tooth.values[i];
      const stepNo = numberAt(step, i);
      const startedN = numberAt(started, i) ?? 0;
      if (toothName === null || toothName === undefined || stepNo === null) {
        continue;
      }
      const finishedN = numberAt(finished, i) ?? 0;
      const quitN = numberAt(quit, i) ?? 0;
      steps.push({
        tooth: String(toothName),
        step: stepNo,
        name: name ? cleanStepName(String(name.values[i] ?? '')) || `Step ${stepNo}` : `Step ${stepNo}`,
        started: startedN,
        finished: finishedN,
        quit: quitN,
        left: numberAt(left, i) ?? 0,
        finishRate: numberAt(finishRate, i) ?? (startedN > 0 ? finishedN / startedN : 0),
        quitRate: numberAt(quitRate, i) ?? (startedN > 0 ? quitN / startedN : 0),
        avgMinutes: numberAt(minutes, i),
      });
    }
  }
  return steps;
}

/** "maxillary-central-incisor" and "Maxillary central incisor" are the same tooth. */
export function sameTooth(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[-_\s]+/g, ' ')
      .trim();
  return norm(a) === norm(b);
}

/** The teeth found in the data, in the order they first appear. */
export function listTeeth(steps: StepStat[]): string[] {
  const teeth: string[] = [];
  for (const s of steps) {
    if (!teeth.some((t) => sameTooth(t, s.tooth))) {
      teeth.push(s.tooth);
    }
  }
  return teeth;
}

/* ---------------------------------------------------------------------------
 * Finding problem steps
 * ------------------------------------------------------------------------- */

function average(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function formatPercent(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}

export function formatMinutes(minutes: number | null): string {
  return minutes === null ? 'no data' : `${Math.round(minutes * 10) / 10} min`;
}

export function formatRatio(ratio: number): string {
  return `${Math.round(ratio * 10) / 10}×`;
}

/** Analyses the steps of one tooth. `steps` may contain other teeth; they are ignored. */
export function analyseTooth(steps: StepStat[], tooth: string, threshold = DEFAULT_THRESHOLD): ToothAnalysis {
  const t = Number.isFinite(threshold) && threshold > 1 ? threshold : DEFAULT_THRESHOLD;
  const own = steps.filter((s) => sameTooth(s.tooth, tooth)).sort((a, b) => a.step - b.step);

  const avgQuitRate = average(own.map((s) => s.quitRate)) ?? 0;
  const avgMinutes = average(own.filter((s) => s.avgMinutes !== null).map((s) => s.avgMinutes as number));

  const analysed = own.map<StepAnalysis>((s) => {
    const quitRatio = avgQuitRate > 0 ? s.quitRate / avgQuitRate : null;
    const timeRatio = avgMinutes && s.avgMinutes !== null ? s.avgMinutes / avgMinutes : null;
    const quitProblem = quitRatio !== null && quitRatio >= t && s.quit >= MIN_QUITTERS;
    const timeProblem = timeRatio !== null && timeRatio >= t;

    const reasons: string[] = [];
    if (quitProblem) {
      reasons.push(
        `${formatPercent(s.quitRate)} of students quit here: ${formatRatio(quitRatio!)} the tooth's average of ${formatPercent(avgQuitRate)}.`
      );
    }
    if (timeProblem) {
      reasons.push(
        `Students spend ${formatMinutes(s.avgMinutes)} here: ${formatRatio(timeRatio!)} the tooth's average of ${formatMinutes(avgMinutes)}.`
      );
    }
    return { ...s, quitRatio, timeRatio, quitProblem, timeProblem, isProblem: quitProblem || timeProblem, reasons };
  });

  return {
    tooth: own[0]?.tooth ?? tooth,
    steps: analysed,
    avgQuitRate,
    avgMinutes,
    maxMinutes: Math.max(0, ...own.map((s) => s.avgMinutes ?? 0)),
    maxQuitRate: Math.max(0, ...own.map((s) => s.quitRate)),
    problemCount: analysed.filter((s) => s.isProblem).length,
    threshold: t,
  };
}

/** The rule above in one short paragraph for the panel's "How is this decided?" box. */
export function explainRule(threshold: number): string {
  const pct = Math.round((threshold - 1) * 100);
  return (
    `For the chosen tooth we take the average quit rate and the average time over all its steps. ` +
    `A step is highlighted when students quit it at least ${formatRatio(threshold)} as often as average ` +
    `(${pct}% more, and at least ${MIN_QUITTERS} students quit), or when they spend at least ` +
    `${formatRatio(threshold)} the average time on it. Lower the "Problem threshold" option to highlight more steps.`
  );
}

/* ---------------------------------------------------------------------------
 * Summary for the AI
 * ------------------------------------------------------------------------- */

/** A short, numbers-only summary of one tooth that is sent to the local AI model. */
export function buildAiSummary(a: ToothAnalysis): string {
  const lines = a.steps.map((s) => {
    const flag = s.isProblem
      ? ` PROBLEM (${[s.quitProblem && 'high quit', s.timeProblem && 'slow'].filter(Boolean).join(', ')})`
      : '';
    return `${s.step}. ${s.name}: ${s.started} started, finish ${formatPercent(s.finishRate)}, quit ${formatPercent(
      s.quitRate
    )}, ${formatMinutes(s.avgMinutes)}${flag}`;
  });
  return [
    `Tooth: ${a.tooth}`,
    `Average per step: quit ${formatPercent(a.avgQuitRate)}, time ${formatMinutes(a.avgMinutes)}.`,
    `Problem rule: quit rate or time at least ${formatRatio(a.threshold)} the average.`,
    'Steps:',
    ...lines,
  ].join('\n');
}
