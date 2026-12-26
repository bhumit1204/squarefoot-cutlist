import { expect, test } from 'vitest';
import { companyProblems, setupSteps, startSettings, unpricedItems } from '../src';
import { sampleSettings } from '../src/samples';

const count = (steps: ReturnType<typeof setupSteps>) => Object.fromEntries(steps.map((s) => [s.id, s.missing.length + s.advice.length]));

test('a new business is asked for everything that stops a quotation or a bill', () => {
  const steps = setupSteps(startSettings);
  expect(count(steps)).toEqual({ company: 2, bills: 1, prices: 5, hardware: 5, labour: 2 });
  expect(steps.flatMap((s) => s.missing)).toHaveLength(companyProblems(startSettings.company).length + unpricedItems(startSettings).length);
});

test('nothing is asked once it is all entered', () => {
  expect(count(setupSteps(sampleSettings))).toEqual({ company: 0, bills: 0, prices: 0, hardware: 0, labour: 0 });
});

test('no labour or margin is only advice', () => {
  const [labour] = setupSteps({ ...sampleSettings, margin: 0 }).slice(-1);
  expect(labour).toEqual({ id: 'labour', missing: [], advice: ['The margin is 0, so jobs are quoted at cost'] });
});
