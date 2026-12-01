import assert from 'node:assert/strict';
import test from 'node:test';

import { androidIntentUrl } from './pwa';

test('builds an Android Chrome intent URL without search or hash', () => {
  assert.equal(
    androidIntentUrl(
      'https://example.com/bike/session?mock=1#finish',
      'com.android.chrome',
    ),
    'intent://example.com/bike/session#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fexample.com%2Fbike%2Fsession;end',
  );
});
