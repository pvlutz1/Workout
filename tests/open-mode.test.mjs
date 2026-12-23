import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openModeMessage } from '../docs/js/core/open-mode.js';

test('says nothing when the site was opened from the Home Screen icon', () => {
  assert.equal(openModeMessage(true), '');
});

test('in a browser, warns about separate data and explains how to add the icon', () => {
  assert.match(openModeMessage(false), /separate data.*Add to Home Screen/);
});
