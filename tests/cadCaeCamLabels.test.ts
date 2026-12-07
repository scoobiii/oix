import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CadCaeCamViewport } from '../src/components/CadCaeCamViewport';
import { CAD_CAE_CAM_LABELS } from '../src/components/cadCaeCamLabels';
import type { GBSInstanceSpec } from '../src/gbs/engine';

const spec: GBSInstanceSpec = {
  name: 'label_contract_test',
  modes: 2,
  squeezing: [0.5, 0.5],
  interferometer: { type: 'identity' },
  transmissivity: [0.9, 0.9],
  detector: 'pnr',
  photonCutoff: 4,
  shots: 1000,
  seed: 42,
  method: 'SIMULACAO_EXATA',
};

describe('CAD/CAE/CAM viewport label contract', () => {
  it('renders demonstration, unapproved-estimate, and G-code validation warnings alongside optical results', () => {
    const markup = renderToStaticMarkup(createElement(CadCaeCamViewport, { spec }));

    expect(markup).toContain(CAD_CAE_CAM_LABELS.geometry);
    expect(markup).toContain(CAD_CAE_CAM_LABELS.estimates);
    expect(markup).toContain(CAD_CAE_CAM_LABELS.gcode);
    expect(markup).toContain('Regressão Óptica MIT OCW');
    expect(markup).toContain('Brewster');
    expect(markup).toContain('Michelson');
  });
});
