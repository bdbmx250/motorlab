/* MotorLab feature host — shared, read-only for feature teams.
   Features register here; app.js boots them after the workbench exists.
   Feature code must never patch core files directly. */
(function (global) {
  const ML = global.MotorLab = global.MotorLab || {};
  const features = new Map();
  const listeners = new Map();
  let booted = false;

  function on(event, handler) {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event).push(handler);
    return function off() {
      const list = listeners.get(event) || [];
      const index = list.indexOf(handler);
      if (index >= 0) list.splice(index, 1);
    };
  }

  function emit(event, payload) {
    const list = listeners.get(event) || [];
    for (const handler of list) {
      try { handler(payload); } catch (error) { console.error('[feature] ' + event, error); }
    }
  }

  function register(name, spec) {
    if (!name || typeof name !== 'string') throw new Error('feature name required');
    if (features.has(name)) throw new Error('feature already registered: ' + name);
    features.set(name, Object.assign({ name: name }, spec || {}));
  }

  function get(name) { return features.get(name); }

  function boot(context) {
    if (booted) return;
    booted = true;
    for (const feature of features.values()) {
      try {
        if (typeof feature.init === 'function') feature.init(context);
      } catch (error) {
        console.error('[feature] init ' + feature.name, error);
      }
    }
    emit('features:ready', context);
  }

  ML.Features = {
    register: register,
    get: get,
    on: on,
    emit: emit,
    boot: boot,
    get names() { return Array.from(features.keys()); }
  };
})(window);
