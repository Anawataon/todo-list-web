import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleEditFeedbackDismissal } from '../../03.Code/frontend/src/edit-feedback.mjs';

test('dismisses edit feedback only after three seconds', ({ mock }) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const dismiss = mock.fn();
  scheduleEditFeedbackDismissal('edit', dismiss);

  mock.timers.tick(2999);
  assert.equal(dismiss.mock.callCount(), 0);
  mock.timers.tick(1);
  assert.equal(dismiss.mock.callCount(), 1);
});

test('preserves add feedback and cancels an obsolete edit timer', ({ mock }) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const dismiss = mock.fn();
  assert.equal(scheduleEditFeedbackDismissal(undefined, dismiss), undefined);
  assert.equal(scheduleEditFeedbackDismissal('add', dismiss), undefined);

  const cancel = scheduleEditFeedbackDismissal('edit', dismiss);
  mock.timers.tick(1500);
  cancel();
  scheduleEditFeedbackDismissal('edit', dismiss);

  mock.timers.tick(1500);
  assert.equal(dismiss.mock.callCount(), 0);
  mock.timers.tick(1500);
  assert.equal(dismiss.mock.callCount(), 1);
});
