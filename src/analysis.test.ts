import { createDataFrame, FieldType } from '@grafana/data';
import {
  analyseTooth,
  buildAiSummary,
  explainRule,
  listTeeth,
  readSteps,
  sameTooth,
  StepStat,
} from './analysis';

/** Makes a step with sensible defaults; quitRate and finishRate follow from the counts. */
function step(n: number, quit: number, minutes: number | null, started = 20, tooth = 'Tooth A'): StepStat {
  const finished = started - quit;
  return {
    tooth,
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

describe('analyseTooth: problem step detection', () => {
  // Average quit rate = (1+1+1+1+6)/5/20 = 0.1, average time = (10+10+10+10+10)/5 = 10 min.
  const steps = [step(1, 1, 10), step(2, 1, 10), step(3, 1, 10), step(4, 1, 10), step(5, 6, 10)];

  it('flags a step whose quit rate is much higher than the tooth average', () => {
    const a = analyseTooth(steps, 'Tooth A', 1.5);
    expect(a.avgQuitRate).toBeCloseTo(0.1);
    const s5 = a.steps[4];
    expect(s5.quitRatio).toBeCloseTo(3);
    expect(s5.quitProblem).toBe(true);
    expect(s5.isProblem).toBe(true);
    expect(s5.reasons[0]).toContain('30% of students quit here');
    expect(a.problemCount).toBe(1);
  });

  it('does not flag normal steps', () => {
    const a = analyseTooth(steps, 'Tooth A', 1.5);
    expect(a.steps.slice(0, 4).every((s) => !s.isProblem && s.reasons.length === 0)).toBe(true);
  });

  it('flags a step where students spend much longer than average', () => {
    const slow = [step(1, 1, 10), step(2, 1, 10), step(3, 1, 30)];
    const a = analyseTooth(slow, 'Tooth A', 1.5);
    // average 16.7 min; 30 min is 1.8x that
    expect(a.steps[2].timeProblem).toBe(true);
    expect(a.steps[2].quitProblem).toBe(false);
    expect(a.steps[2].reasons[0]).toContain('Students spend 30 min here');
  });

  it('ignores a high quit rate when fewer than 2 students quit', () => {
    // Step 3: 1 of 5 quit = 20%, far above average, but just one student.
    const small = [step(1, 0, 10), step(2, 0, 10), step(3, 1, 10, 5)];
    const a = analyseTooth(small, 'Tooth A', 1.5);
    expect(a.steps[2].quitRatio).toBeGreaterThan(1.5);
    expect(a.steps[2].isProblem).toBe(false);
  });

  it('highlights fewer steps when the threshold is raised', () => {
    const mixed = [step(1, 1, 10), step(2, 2, 10), step(3, 3, 10), step(4, 4, 10)];
    // average quit rate 0.125; ratios 0.4, 0.8, 1.2, 1.6
    expect(analyseTooth(mixed, 'Tooth A', 1.1).problemCount).toBe(2);
    expect(analyseTooth(mixed, 'Tooth A', 1.5).problemCount).toBe(1);
    expect(analyseTooth(mixed, 'Tooth A', 2).problemCount).toBe(0);
  });

  it('flags nothing when nobody quits and every step takes the same time', () => {
    const calm = [step(1, 0, 5), step(2, 0, 5), step(3, 0, 5)];
    const a = analyseTooth(calm, 'Tooth A');
    expect(a.avgQuitRate).toBe(0);
    expect(a.problemCount).toBe(0);
  });

  it('handles steps without time data', () => {
    const a = analyseTooth([step(1, 0, null), step(2, 0, 10), step(3, 0, 10)], 'Tooth A');
    expect(a.avgMinutes).toBe(10);
    expect(a.steps[0].timeRatio).toBeNull();
    expect(a.steps[0].timeProblem).toBe(false);
  });

  it('only looks at the chosen tooth and sorts steps by number', () => {
    const data = [step(2, 0, 10, 20, 'Tooth A'), step(1, 0, 10, 20, 'Tooth A'), step(1, 15, 99, 20, 'Tooth B')];
    const a = analyseTooth(data, 'tooth a');
    expect(a.steps.map((s) => s.step)).toEqual([1, 2]);
    expect(a.problemCount).toBe(0);
  });

  it('falls back to the default threshold for nonsense values', () => {
    expect(analyseTooth(steps, 'Tooth A', 0).threshold).toBe(1.5);
    expect(analyseTooth(steps, 'Tooth A', NaN).threshold).toBe(1.5);
  });
});

describe('readSteps', () => {
  it('reads the Toothcraft data source "Step funnel" table', () => {
    const frame = createDataFrame({
      fields: [
        { name: 'Tooth', type: FieldType.string, values: ['Maxillary central incisor', 'Maxillary central incisor'] },
        { name: 'Step', type: FieldType.number, values: [1, 2] },
        { name: 'Step name', type: FieldType.string, values: ['1. prepare', '2. draw'] },
        { name: 'Started', type: FieldType.number, values: [10, 9] },
        { name: 'Finished', type: FieldType.number, values: [9, 7] },
        { name: 'Quit', type: FieldType.number, values: [1, 2] },
        { name: 'Left', type: FieldType.number, values: [0, 1] },
        { name: 'Finish rate', type: FieldType.number, values: [0.9, 0.778] },
        { name: 'Quit rate', type: FieldType.number, values: [0.1, 0.222] },
        { name: 'Avg minutes', type: FieldType.number, values: [3.5, null] },
      ],
    });
    const steps = readSteps([frame]);
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({ tooth: 'Maxillary central incisor', step: 1, name: 'prepare', quitRate: 0.1 });
    expect(steps[1].name).toBe('draw');
    expect(steps[1].avgMinutes).toBeNull();
  });

  it('works with the raw API names and computes missing rates', () => {
    const frame = createDataFrame({
      fields: [
        { name: 'tooth', type: FieldType.string, values: ['x'] },
        { name: 'step', type: FieldType.number, values: [4] },
        { name: 'step_id', type: FieldType.string, values: ['fossa'] },
        { name: 'started', type: FieldType.number, values: [8] },
        { name: 'finished', type: FieldType.number, values: [6] },
        { name: 'quit', type: FieldType.number, values: [2] },
      ],
    });
    const [s] = readSteps([frame]);
    expect(s.name).toBe('fossa');
    expect(s.finishRate).toBe(0.75);
    expect(s.quitRate).toBe(0.25);
  });

  it('skips frames that are not step data', () => {
    const frame = createDataFrame({ fields: [{ name: 'Time', type: FieldType.time, values: [1] }] });
    expect(readSteps([frame])).toEqual([]);
  });
});

describe('tooth helpers', () => {
  it('treats API ids and readable names as the same tooth', () => {
    expect(sameTooth('maxillary-central-incisor', 'Maxillary central incisor')).toBe(true);
    expect(sameTooth('maxillary-central-incisor', 'Maxillary first premolar')).toBe(false);
  });

  it('lists each tooth once', () => {
    expect(listTeeth([step(1, 0, 1, 5, 'A'), step(2, 0, 1, 5, 'A'), step(1, 0, 1, 5, 'B')])).toEqual(['A', 'B']);
  });
});

describe('texts', () => {
  it('explains the rule with the chosen threshold', () => {
    expect(explainRule(2)).toContain('at least 2×');
    expect(explainRule(1.5)).toContain('50% more');
  });

  it('builds a short numbers-only summary for the AI', () => {
    const summary = buildAiSummary(analyseTooth([step(1, 1, 10), step(2, 1, 10), step(3, 6, 10)], 'Tooth A'));
    expect(summary).toContain('Tooth: Tooth A');
    expect(summary).toContain('3. step-3: 20 started, finish 70%, quit 30%, 10 min PROBLEM (high quit)');
    expect(summary.split('\n').length).toBeLessThan(10);
  });
});
