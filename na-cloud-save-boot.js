(function () {
  if (window.__NA_GAME_SAVE_TRACKER__) return;
  var dirty = new Set();
  var suspended = 0;
  var blocked = /^(carsongames_supabase_auth|nastuff_|cg-|chat-|theme|deviceban|device_ban|supabase|sb-)/i;
  var cache = /(cache|cached|asset|blob|wasm|image|thumbnail|resource|offline|service.?worker|game.?file)/i;
  function valid(key) {
    return typeof key === "string" && key.length > 0 && key.length <= 500 &&
      !blocked.test(key) && !cache.test(key);
  }
  var proto = Storage.prototype;
  var originalGet = proto.getItem;
  var originalSet = proto.setItem;
  var originalRemove = proto.removeItem;
  var originalClear = proto.clear;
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
    valid: valid
  };
  import("/stuffplay/na-cloud-save.js").catch(function (error) {
    console.warn("[NAStuff cloud saves] Could not start:", error);
  });
})();