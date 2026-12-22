import base from '@jsisques/eslint-config';
import { ddd } from '@jsisques/eslint-config/ddd';

export default [
  { ignores: ['dist/', 'coverage/'] },
  // Since 0.3.0 the entry points are functions: call `base()` instead of spreading it.
  ...base(),
  ...ddd({
    layout: 'library',
    drivingLayer: ['transport', 'presentation'],
    // The kit ships base/value classes whose constructors take `(value, options)` by design
    // (value objects and their exceptions). `propsRuleIgnores` (0.4.0) exempts exactly those
    // files from `jsisques/props-constructor` (DDD-8), keeping the rule active everywhere else.
    // Verified against 0.4.0: every DDD-8 finding is under `src/domain/value-objects/` (the only
    // props-kind folder the kit populates besides `events/`, which already passes).
    propsRuleIgnores: ['src/domain/value-objects/**'],
  }),
];