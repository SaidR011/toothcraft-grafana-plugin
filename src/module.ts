import { PanelPlugin, SelectableValue } from '@grafana/data';
import { StuckOptions } from './types';
import { StuckPanel } from './components/StuckPanel';
import { DEFAULT_THRESHOLD, listTeeth, readSteps } from './analysis';
import { DEFAULT_LM_STUDIO_URL } from './lmstudio';
import { DEFAULT_ADVICE_URL } from './ai';

const AI = ['AI advice'];

export const plugin = new PanelPlugin<StuckOptions>(StuckPanel).setPanelOptions((builder) => {
  return builder
    .addSelect({
      path: 'tooth',
      name: 'Tooth to analyse',
      description: 'Pick a tooth, or leave it on "Choose in the panel" to switch teeth inside the panel.',
      defaultValue: '',
      settings: {
        allowCustomValue: true,
        options: [{ label: 'Choose in the panel', value: '' }],
        // Offer the teeth that are in the panel's data.
        getOptions: async (context) => {
          const teeth = listTeeth(readSteps(context.data ?? []));
          return [
            { label: 'Choose in the panel', value: '' },
            ...teeth.map<SelectableValue<string>>((t) => ({ label: t, value: t })),
          ];
        },
      },
    })
    .addSliderInput({
      path: 'threshold',
      name: 'Problem threshold (× average)',
      description:
        "A step is a problem when its quit rate or time is at least this many times the tooth's average. Lower = more steps highlighted.",
      defaultValue: DEFAULT_THRESHOLD,
      settings: { min: 1.1, max: 3, step: 0.1 },
    })
    .addColorPicker({
      path: 'highlightColor',
      name: 'Highlight color',
      description: 'Color for problem steps.',
      defaultValue: 'orange',
    })
    .addBooleanSwitch({
      path: 'showAi',
      name: 'Show AI advice',
      description: 'Ask an AI which steps to improve and how. Only the step numbers are sent.',
      defaultValue: true,
      category: AI,
    })
    .addRadio({
      path: 'aiProvider',
      name: 'AI',
      description:
        'Claude answers through the Toothcraft website (no key needed here). LM Studio runs a model on this computer.',
      defaultValue: 'claude',
      settings: {
        options: [
          { value: 'claude', label: 'Claude' },
          { value: 'lmstudio', label: 'LM Studio' },
        ],
      },
      category: AI,
      showIf: (o) => o.showAi,
    })
    .addTextInput({
      path: 'adviceUrl',
      name: 'Advice URL',
      description: "The Toothcraft website's advice service, which asks Claude.",
      defaultValue: DEFAULT_ADVICE_URL,
      settings: { placeholder: DEFAULT_ADVICE_URL },
      category: AI,
      showIf: (o) => o.showAi && o.aiProvider !== 'lmstudio',
    })
    .addTextInput({
      path: 'lmStudioUrl',
      name: 'LM Studio URL',
      description: "Address of LM Studio's local server.",
      defaultValue: DEFAULT_LM_STUDIO_URL,
      settings: { placeholder: DEFAULT_LM_STUDIO_URL },
      category: AI,
      showIf: (o) => o.showAi && o.aiProvider === 'lmstudio',
    })
    .addTextInput({
      path: 'lmStudioModel',
      name: 'Model',
      description:
        'Model id from LM Studio, e.g. google/gemma-4-26b-a4b-qat. Leave empty to use the first loaded model.',
      defaultValue: '',
      settings: { placeholder: 'First loaded model' },
      category: AI,
      showIf: (o) => o.showAi && o.aiProvider === 'lmstudio',
    });
});
