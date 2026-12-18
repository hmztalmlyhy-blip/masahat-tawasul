/*
 * Android bridge for "مساحة التواصل".
 * Loaded before the page's own script. Does nothing outside the Android app.
 *  1. Mirrors localStorage into native SharedPreferences (data survives app restarts / storage clears).
 *  2. Provides window.SpeechRecognition backed by Android's SpeechRecognizer.
 *  3. Keeps the Android status bar colour in sync with the selected theme.
 * Text-to-speech and microphone permission use the page's own AndroidAPI adapter
 * (speakText / stopSpeaking / requestPermission), implemented natively.
 */
(function () {
  "use strict";
  var B = window.AndroidAPI;
  if (!B) return;

  /* ---------- 1. Persistent storage mirror ---------- */
  try {
    if (typeof B.loadStorage === "function") {
      var saved = JSON.parse(B.loadStorage() || "{}");
      Object.keys(saved).forEach(function (k) {
        if (window.localStorage.getItem(k) === null) window.localStorage.setItem(k, saved[k]);
      });
      var proto = Storage.prototype;
      var origSet = proto.setItem, origRemove = proto.removeItem, origClear = proto.clear;
      proto.setItem = function (k, v) {
        origSet.call(this, k, v);
        if (this === window.localStorage) { try { B.saveItem(String(k), String(v)); } catch (e) {} }
      };
      proto.removeItem = function (k) {
        origRemove.call(this, k);
        if (this === window.localStorage) { try { B.removeItem(String(k)); } catch (e) {} }
      };
      proto.clear = function () {
        origClear.call(this);
        if (this === window.localStorage) { try { B.clearStorage(); } catch (e) {} }
      };
    }
  } catch (e) { /* storage unavailable: the page still works */ }

  /* ---------- 2. SpeechRecognition on top of Android SpeechRecognizer ---------- */
  if (typeof B.startRecognition === "function") {
    var seq = 0, sessions = {}, active = null;

    var NativeRecognition = function () {
      if (typeof B.isRecognitionAvailable === "function" && !B.isRecognitionAvailable()) {
        throw new Error("Speech recognition service is not available on this device");
      }
      this.lang = "ar-SA";
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this.processLocally = false;
      this.grammars = null;
      this.onstart = this.onend = this.onerror = this.onresult = this.onnomatch = null;
      this.onaudiostart = this.onaudioend = this.onspeechstart = this.onspeechend = null;
      this._id = ++seq;
      this._running = false;
      this._listeners = {};
    };
    var P = NativeRecognition.prototype;

    P.addEventListener = function (type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); };
    P.removeEventListener = function (type, fn) {
      var l = this._listeners[type] || [];
      var i = l.indexOf(fn);
      if (i >= 0) l.splice(i, 1);
    };
    P._emit = function (type, extra) {
      var ev = { type: type, target: this };
      if (extra) for (var k in extra) ev[k] = extra[k];
      var h = this["on" + type];
      try { if (typeof h === "function") h.call(this, ev); } catch (e) { console.error(e); }
      (this._listeners[type] || []).slice().forEach(function (fn) {
        try { fn.call(this, ev); } catch (e) { console.error(e); }
      }, this);
    };
    P.start = function () {
      if (this._running) throw new DOMException("recognition has already started", "InvalidStateError");
      if (active && active !== this) active.abort();
      this._running = true;
      active = this;
      sessions[this._id] = this;
      var offline = !!this.processLocally || navigator.onLine === false;
      B.startRecognition(this._id, String(this.lang || "ar-SA"), offline);
    };
    P.stop = function () { if (this._running) B.stopRecognition(this._id); };
    P.abort = function () {
      if (!this._running) return;
      B.cancelRecognition(this._id);
      var self = this;
      setTimeout(function () { self._finish(); }, 0);
    };
    P._finish = function () {
      if (!this._running) return;
      this._running = false;
      delete sessions[this._id];
      if (active === this) active = null;
      this._emit("end");
    };

    window.__masahatSTT = {
      dispatch: function (m) {
        var s = sessions[m.id];
        if (!s) return;
        if (m.type === "start") {
          s._emit("audiostart"); s._emit("start");
        } else if (m.type === "result") {
          var alt = { transcript: m.text || "", confidence: m.confidence || 0 };
          var res = [alt]; res.isFinal = true; res.item = function (i) { return this[i]; };
          var list = [res]; list.item = function (i) { return this[i]; };
          s._emit("result", { resultIndex: 0, results: list });
        } else if (m.type === "error") {
          s._emit("error", { error: m.error || "network", message: m.error || "" });
        } else if (m.type === "end") {
          s._finish();
        }
      }
    };

    ["SpeechRecognition", "webkitSpeechRecognition"].forEach(function (name) {
      try {
        Object.defineProperty(window, name, { value: NativeRecognition, configurable: true, writable: true });
      } catch (e) { window[name] = NativeRecognition; }
    });
  }

  /* ---------- 3. System bar colour follows the page theme ---------- */
  function syncBars() {
    try {
      var c = getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim();
      if (/^#[0-9a-fA-F]{6}$/.test(c) && typeof B.setThemeColor === "function") B.setThemeColor(c);
    } catch (e) {}
  }
  document.addEventListener("DOMContentLoaded", function () {
    syncBars();
    new MutationObserver(syncBars).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-mode"] });
  });
})();
