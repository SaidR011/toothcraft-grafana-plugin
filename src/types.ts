import { AiProvider } from './ai';

export interface StuckOptions {
  /** Tooth to analyse. Empty = choose inside the panel. */
  tooth: string;
  /** How many times the tooth's average a step must reach to count as a problem. */
  threshold: number;
  /** Color used to highlight problem steps (a Grafana color name or hex). */
  highlightColor: string;
  showAi: boolean;
  /** Which AI writes the advice. Missing in older dashboards = Claude. */
  aiProvider?: AiProvider;
  /** The Toothcraft website's advice endpoint (Claude). */
  adviceUrl?: string;
  lmStudioUrl: string;
  /** LM Studio model id. Empty = first loaded chat model. */
  lmStudioModel: string;
}
