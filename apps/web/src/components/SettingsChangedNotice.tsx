import { updateJobSettings } from '@squarefoot/core';
import { useJob } from '../state/JobContext';
import { newRecord } from '../state/records';
import { sameSetup } from '../state/sameSetup';
import { useSettings } from '../state/SettingsContext';
import { Button } from './Button';
import { Notice } from './Notice';

/** A job keeps its own copy of the settings, so that quotes don't change behind your back. */
export function SettingsChangedNotice() {
  const { settings } = useSettings();
  const { order, updateOrder } = useJob();
  if (sameSetup(order.settingsSnapshot, settings)) return null;

  return (
    <Notice
      tone="warning"
      action={
        <Button onClick={() => updateOrder(updateJobSettings(order, settings, newRecord))}>
          Update this job
        </Button>
      }
    >
      Setup has changed. This job still uses the materials, rates and rules it was made with.
    </Notice>
  );
}
