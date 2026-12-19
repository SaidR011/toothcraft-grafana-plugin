import { PanelPlugin, SelectableValue } from '@grafana/data';
import { StuckOptions } from './types';
import { StuckPanel } from './components/StuckPanel';
import { DEFAULT_THRESHOLD, listTeeth, readSteps } from './analysis';
import { DEFAULT_LM_STUDIO_URL } from './lmstudio';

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
      description: 'Ask a local LM Studio model for advice on which steps to improve.',
      defaultValue: true,
      category: AI,
    })
    .addTextInput({
      path: 'lmStudioUrl',
      name: 'LM Studio URL',
      description: "Address of LM Studio's local server.",
      defaultValue: DEFAULT_LM_STUDIO_URL,
      settings: { placeholder: DEFAULT_LM_STUDIO_URL },
      category: AI,
      showIf: (o) => o.showAi,
    })
    .addTextInput({
      path: 'lmStudioModel',
      name: 'Model',
      description: 'Model id from LM Studio, e.g. google/gemma-4-26b-a4b-qat. Leave empty to use the first loaded model.',
      defaultValue: '',
      settings: { placeholder: 'First loaded model' },
      category: AI,
      showIf: (o) => o.showAi,
    });
});
