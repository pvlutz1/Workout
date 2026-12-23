import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openModeMessage } from '../docs/js/core/open-mode.js';

test('says when the site was opened from the Home Screen icon', () => {
  assert.match(openModeMessage(true), /Home Screen icon/);
});

test('explains how to add the icon when opened in a browser', () => {
  assert.match(openModeMessage(false), /Add this page to your Home Screen/);
});
