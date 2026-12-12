(function (root) {
  'use strict';

  // Taking a snapshot keeps registrations during an invocation for the next invocation.
  function create(action) {
    const features = new Map();

    function register(name, callbacks) {
      if (!features.has(name)) features.set(name, callbacks);
    }

    function run(...args) {
      const steps = Array.from(features.values());
      let firstEntered = steps.length;
      let result;
      for (let index = steps.length - 1; index >= 0; index--) {
        const step = steps[index];
        if (step.allow && !step.allow(...args)) {
          result = step.denied?.(...args);
          break;
        }
        step.before?.(...args);
        firstEntered = index;
      }
      if (firstEntered === 0) result = action(...args);
      for (let index = firstEntered; index < steps.length; index++) {
        steps[index].after?.(...args);
      }
      return result;
    }

    return { register, run };
  }

  if (typeof module === 'object') module.exports = { create };
  else root.ViewLifecycle = { create };
})(globalThis);
