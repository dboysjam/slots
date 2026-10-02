(function () {
  "use strict";

  var ctx = null;
  var enabled = false;

  function audio() {
    if (!ctx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, type, peak) {
    var ac = audio();
    if (!ac) return;
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak || 0.14, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function sweep(from, to, start, dur, peak) {
    var ac = audio();
    if (!ac) return;
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak || 0.09, t0 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  var Sfx = {
    isEnabled: function () { return enabled; },
    setEnabled: function (on) {
      enabled = !!on;
      if (enabled) audio();
    },
    click: function () { if (enabled) tone(420, 0, 0.06, "square", 0.05); },
    reelStop: function (i) {
      if (!enabled) return;
      tone(160 + i * 40, 0, 0.12, "triangle", 0.12);
    },
    win: function (amount) {
      if (!enabled) return;
      var scale = Math.min(1, 0.55 + amount / 200);
      var notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (f, i) { tone(f * scale, i * 0.09, 0.22, "triangle", 0.12); });
    },
    jackpot: function () {
      if (!enabled) return;
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach(function (f, i) { tone(f, i * 0.11, 0.3, "square", 0.1); });
      sweep(300, 2200, 0.05, 0.6, 0.05);
    },
    coin: function () {
      if (!enabled) return;
      tone(1200, 0, 0.07, "square", 0.08);
      tone(1800, 0.07, 0.16, "square", 0.07);
    },
    reveal: function () {
      if (!enabled) return;
      tone(660, 0, 0.07, "triangle", 0.1);
      tone(990, 0.06, 0.14, "triangle", 0.08);
    },
    bust: function () {
      if (!enabled) return;
      sweep(420, 70, 0, 0.35, 0.09);
    },
    feature: function () {
      if (!enabled) return;
      var notes = [392, 523.25, 659.25, 880, 1174.7];
      notes.forEach(function (f, i) { tone(f, i * 0.07, 0.24, "square", 0.08); });
    },
    levelup: function () {
      if (!enabled) return;
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach(function (f, i) { tone(f, i * 0.08, 0.3, "triangle", 0.11); });
    }
  };

  window.Sfx = Sfx;
})();
