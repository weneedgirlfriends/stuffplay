(function () {
  if (window.__NA_GAME_SAVE_TRACKER__) return;
  var dirty = new Set();
  var suspended = 0;
  var blocked = /^(carsongames_supabase_auth|nastuff_|cg-|chat-|theme|deviceban|device_ban|supabase|sb-|selenite\\.|instance$|cdn$|tab$|ga$|discordicon$|blockclose$|tabdisguise$|customtheme$)/i;
  var cache = /(cache|cached|asset|blob|wasm|image|thumbnail|resource|offline|service.?worker|game.?file)/i;
  function valid(key) {
    return typeof key === "string" && key.length > 0 && key.length <= 500 &&
      !blocked.test(key) && !cache.test(key) && !/(supabase|auth|token|session|analytics|impression)/i.test(key);
  }
  var proto = Storage.prototype;
  var originalGet = proto.getItem;
  var originalSet = proto.setItem;
  var originalRemove = proto.removeItem;
  var originalClear = proto.clear;
  function snapshot() {
    var values = new Map();
    for (var i = 0; i < window.localStorage.length; i++) {
      var key = proto.key.call(window.localStorage, i);
      if (valid(key)) values.set(key, originalGet.call(window.localStorage, key));
    }
    return values;
  }
  var baseline = snapshot();
  proto.getItem = function (key) {
    var value = originalGet.call(this, key);
    if (!suspended && this === window.localStorage && valid(String(key))) dirty.add(String(key));
    return value;
  };
  proto.setItem = function (key, value) {
    var result = originalSet.call(this, key, value);
    if (!suspended && this === window.localStorage && valid(String(key))) dirty.add(String(key));
    return result;
  };
  proto.removeItem = function (key) {
    var result = originalRemove.call(this, key);
    if (!suspended && this === window.localStorage && valid(String(key))) dirty.add(String(key));
    return result;
  };
  proto.clear = function () {
    if (this === window.localStorage) {
      for (var i = 0; i < this.length; i++) {
        var key = this.key(i);
        if (valid(key)) dirty.add(key);
      }
    }
    return originalClear.call(this);
  };
  window.__NA_GAME_SAVE_TRACKER__ = {
    dirty: dirty,
    suspend: function (fn) { suspended++; try { return fn(); } finally { suspended--; } },
    get: function (key) { return originalGet.call(window.localStorage, key); },
    set: function (key, value) { originalSet.call(window.localStorage, key, value); },
    remove: function (key) { originalRemove.call(window.localStorage, key); },
    valid: valid,
    scan: function () {
      var current = snapshot();
      var keys = new Set([...baseline.keys(), ...current.keys()]);
      keys.forEach(function (key) {
        if (baseline.get(key) !== current.get(key) || baseline.has(key) !== current.has(key)) dirty.add(key);
      });
    },
    commit: function (payload) {
      Object.keys(payload).forEach(function (key) {
        if (payload[key] === null) baseline.delete(key);
        else baseline.set(key, payload[key]);
      });
    }
  };
  import("/stuffplay/na-cloud-save.js").catch(function (error) {
    console.warn("[NAStuff cloud saves] Could not start:", error);
  });
})();