/* Josh & Anaika · wedding invitation */
(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  function byId(id) { return document.getElementById(id); }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }

  /* ---------- lighter mode (low-powered phones or "reduce motion") ---------- */
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var conn = navigator.connection || {};
  var lowPower = (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
                 (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
                 conn.saveData === true;
  var lite = reduceMotion || lowPower || /[?&]lite\b/.test(location.search);
  if (lite) root.classList.add('lite');

  var WEDDING = Date.UTC(2027, 0, 9, 5, 30, 0); // Saturday 9 January 2027, 11:00 AM IST

  /* ---------- music ---------- */
  /* One piece for each section, in page order.
     start: seconds into the piece where it first comes in; end: where it loops, skipping silence at the end;
     gain: evens out the loudness of the different recordings */
  var TRACKS = [
    { file: 'music/01-invitation_air-on-the-g-string.mp3', start: 0, gain: 1 },
    { file: 'music/02-countdown_sheep-may-safely-graze.mp3', start: 0, end: 235, gain: 1.25 },
    { file: 'music/03-the-day_canon-in-d.mp3', start: 20, gain: 1.1 },
    { file: 'music/04-ceremony_jesu-joy-of-mans-desiring.mp3', start: 0.5, end: 191, gain: 2.1 },
    { file: 'music/05-photos_clair-de-lune.mp3', start: 0, gain: 1.4 },
    { file: 'music/06-card_salut-damour.mp3', start: 2.5, end: 154, gain: 1.85 },
    { file: 'music/07-contact_gymnopedie-no-1.mp3', start: 0, end: 170, gain: 1.2 },
    { file: 'music/08-footer_wedding-march.mp3', start: 0, end: 292, gain: 2 }
  ];
  var FADE = 2;             // seconds for a crossfade
  var TRACK_DWELL = 600;    // ms a guest stays in a part before the piece changes, so a quick flick past doesn't swap it
  var VOLUME = 1;
  var BLUR_TONE = 700;      // how muffled the music gets at full scrolling speed, in Hz

  /* What each part of the page sounds like. To change the feel of a section, change its line.
     track: which piece from TRACKS
     key:   the piece's key, in semitones above or below D, so the small sounds stay in tune with it
     tone:  how bright, in Hz; lower is more muffled, as if from another room
     room:  how much church echo, 0 to 1
     level: how loud, 0 to 1
     cue:   a small sound on arriving, from CUES below */
  var SCENES = {
    invitation: { track: 0, key: 0,  tone: 12000, room: 0.12, level: 1,    cue: 'chime' },
    countdown:  { track: 1, key: -4, tone: 5000,  room: 0.25, level: 0.9,  cue: null },
    'the-day':  { track: 2, key: 0,  tone: 12000, room: 0.7,  level: 1,    cue: 'bell' },
    ceremony:   { track: 3, key: 5,  tone: 9000,  room: 0.55, level: 0.95, cue: 'chime' },
    photos:     { track: 4, key: -1, tone: 14000, room: 0.2,  level: 1,    cue: 'harp' },
    card:       { track: 5, key: 2,  tone: 9000,  room: 0.2,  level: 0.95, cue: 'chime' },
    contact:    { track: 6, key: 0,  tone: 6000,  room: 0.1,  level: 0.8,  cue: null },
    footer:     { track: 7, key: -2, tone: 14000, room: 0.4,  level: 1,    cue: 'last-bell' }
  };

  /* The small sounds are made in the browser, so they need no files. Each is [pitch multiple, loudness, length].
     Notes are written in D and shifted to the key of the section's piece.
     wait: seconds after arriving; rest: seconds before the same sound can play again */
  var BELL = [[0.5, 0.5, 1], [1, 1, 0.8], [1.2, 0.3, 0.6], [1.5, 0.22, 0.5], [2, 0.45, 0.35], [3, 0.14, 0.2], [4.2, 0.07, 0.12]];
  var CHIME = [[1, 1, 1], [2.76, 0.18, 0.4], [5.4, 0.06, 0.2]];
  var PLUCK = [[1, 1, 1], [2, 0.35, 0.5], [3, 0.1, 0.3]];
  var CUES = {
    dust:         { sound: CHIME, notes: [2349.32, 1760, 1479.98, 1174.66, 880], gap: 0.11, peak: 0.05, decay: 1.6, wait: 0, rest: 6 },
    chime:        { sound: CHIME, notes: [880, 1174.66], gap: 0.16, peak: 0.06, decay: 1.6, wait: 1.6, rest: 6 },
    bell:         { sound: BELL, notes: [293.66, 293.66], gap: 2.2, peak: 0.09, decay: 6, wait: 0.25, rest: 8 },
    'last-bell':  { sound: BELL, notes: [293.66], gap: 0, peak: 0.08, decay: 7, wait: 1.6, rest: 8 },
    harp:         { sound: PLUCK, notes: [587.33, 659.25, 739.99, 880, 987.77, 1174.66], gap: 0.07, peak: 0.07, decay: 1.6, wait: 2, rest: 6 },
    tick:         { sound: [[1, 1, 1], [1.9, 0.5, 0.6]], notes: [2100], gap: 0, peak: 0.03, decay: 0.06, wait: 0, rest: 0 }
  };

  function glide(param, value, now, smooth) {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, smooth);
  }

  var Music = {
    mode: null,        // 'webaudio' | 'element' | 'single'
    on: true,
    current: -1,
    wanted: 0,
    scene: 'invitation',
    moving: 0,         // how fast the guest is scrolling, 0 to 1
    heading: 1,        // 1 going down the page, -1 going back up
    ctx: null, master: null, voice: null,
    level: null, tone: null, wet: null, cues: null,
    buffers: [], loading: [], offsets: TRACKS.map(function (t) { return t.start; }), lastCue: {},
    trackTimer: null, cueTimer: null, stillTimer: null,
    els: [], fadeTimer: null,

    begin: function () {
      try {
        // Opened straight from the folder (file://): browsers won't let the page read the files,
        // so play them through normal audio players with volume fades.
        if (location.protocol === 'file:') { this.startElements(); return; }
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { this.startSingle(); return; }
        if (navigator.audioSession) { try { navigator.audioSession.type = 'playback'; } catch (e) {} }
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = VOLUME;
        this.master.connect(this.ctx.destination);
        this.buildMix();
        // unlock audio on iPhones: play one silent sample inside the tap
        var silent = this.ctx.createBufferSource();
        silent.buffer = this.ctx.createBuffer(1, 1, 22050);
        silent.connect(this.ctx.destination);
        silent.start(0);
        this.mode = 'webaudio';
        var self = this;
        // gold dust falling as the cover opens
        var waking = this.ctx.resume && this.ctx.resume();
        if (waking && waking.then) waking.then(function () { self.cue('dust'); }, function () {});
        this.load(0).then(function () {
          self.switchTo(self.wanted);
        }).catch(function () {
          // the phone can't decode or fetch: fall back to the first piece only
          self.startSingle();
        });
      } catch (e) {
        this.startSingle();
      }
    },

    load: function (i) {
      var self = this;
      if (this.buffers[i]) return Promise.resolve(this.buffers[i]);
      if (this.loading[i]) return this.loading[i];
      var job = fetch(TRACKS[i].file)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(function (data) {
          return new Promise(function (resolve, reject) {
            var p = self.ctx.decodeAudioData(data, resolve, reject);
            if (p && p.then) p.then(resolve, reject);
          });
        })
        .then(function (buf) {
          if (self.loading[i] === job || self.wanted === i) self.buffers[i] = buf;
          return buf;
        })
        .catch(function (e) {
          if (self.loading[i] === job) self.loading[i] = null;
          throw e;
        });
      this.loading[i] = job;
      return job;
    },

    /* only the piece playing and the next one along stay in memory; the others load when needed */
    prepare: function (i) {
      var next = i + this.heading;
      for (var k = 0; k < TRACKS.length; k++) {
        if (k !== i && k !== next) { this.buffers[k] = null; this.loading[k] = null; }
      }
      if (!lite && next >= 0 && next < TRACKS.length) this.load(next).catch(function () {});
    },

    play: function (i) {
      if (this.mode !== 'webaudio' || !this.buffers[i] || i === this.current) return;
      var ctx = this.ctx, now = ctx.currentTime, old = this.voice;
      var src = ctx.createBufferSource();
      var gain = ctx.createGain();
      src.buffer = this.buffers[i];
      src.loop = true;
      if (TRACKS[i].end) src.loopEnd = TRACKS[i].end;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(TRACKS[i].gain, now + (old ? FADE : 1.5));
      src.connect(gain);
      gain.connect(this.level);
      src.start(now, this.offsets[i]);
      if (old) {
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setValueAtTime(old.gain.gain.value, now);
        old.gain.gain.linearRampToValueAtTime(0, now + FADE);
        try { old.src.stop(now + FADE + 0.2); } catch (e) {}
        // remember the place, so scrolling back picks this piece up where it left off
        this.offsets[this.current] = (old.from + now - old.began) % (TRACKS[this.current].end || old.src.buffer.duration);
      }
      this.voice = { src: src, gain: gain, began: now, from: this.offsets[i] };
      this.current = i;
    },

    /* pieces > level > tone > speakers, with tone > echo > speakers alongside; the small sounds join after tone */
    buildMix: function () {
      var ctx = this.ctx, s = SCENES[this.scene];
      this.level = ctx.createGain();
      this.level.gain.value = s.level;
      this.tone = ctx.createBiquadFilter();
      this.tone.type = 'lowpass';
      this.tone.Q.value = 0.5;
      this.tone.frequency.value = s.tone;
      this.level.connect(this.tone);
      this.tone.connect(this.master);
      this.cues = ctx.createGain();
      this.cues.connect(this.master);
      if (lite) return;
      var echo = ctx.createConvolver();
      echo.buffer = this.churchEcho();
      echo.connect(this.master);
      this.wet = ctx.createGain();
      this.wet.gain.value = s.room;
      this.tone.connect(this.wet);
      this.wet.connect(echo);
      var cueEcho = ctx.createGain();
      cueEcho.gain.value = 0.6;
      this.cues.connect(cueEcho);
      cueEcho.connect(echo);
    },

    /* a made-up church: a few seconds of fading noise that gets darker as it dies away */
    churchEcho: function () {
      var rate = this.ctx.sampleRate, len = Math.floor(rate * 3.2);
      var echo = this.ctx.createBuffer(2, len, rate);
      for (var ch = 0; ch < 2; ch++) {
        var data = echo.getChannelData(ch), last = 0;
        for (var k = 0; k < len; k++) {
          var t = k / len;
          last += (Math.random() * 2 - 1 - last) * (1 - 0.9 * t);
          data[k] = last * Math.pow(1 - t, 3);
        }
      }
      return echo;
    },

    /* arriving at a part of the page: the sound changes straight away, the piece just after */
    enterScene: function (name) {
      var self = this, s = SCENES[name];
      if (s.track !== this.wanted) this.heading = s.track > this.wanted ? 1 : -1;
      this.scene = name;
      this.applyMix(0.35);
      clearTimeout(this.trackTimer);
      this.trackTimer = setTimeout(function () { self.switchTo(SCENES[self.scene].track); }, TRACK_DWELL);
      clearTimeout(this.cueTimer);
      if (s.cue) this.cueTimer = setTimeout(function () { self.cue(s.cue); }, CUES[s.cue].wait * 1000);
    },

    applyMix: function (smooth) {
      if (this.mode !== 'webaudio') return;
      var s = SCENES[this.scene], m = this.moving, now = this.ctx.currentTime;
      glide(this.level.gain, s.level * (1 - 0.2 * m), now, smooth);
      glide(this.tone.frequency, Math.pow(s.tone, 1 - m) * Math.pow(BLUR_TONE, m), now, smooth);
      if (this.wet) glide(this.wet.gain, Math.min(1, s.room + 0.4 * m), now, smooth);
    },

    /* scrolling blurs the music a little, and it comes back into focus when the guest stops */
    motion: function (speed) {
      if (this.mode !== 'webaudio' || lite) return;
      var self = this;
      this.moving = Math.min(1, speed / 2.5);
      this.applyMix(0.08);
      clearTimeout(this.stillTimer);
      this.stillTimer = setTimeout(function () { self.moving = 0; self.applyMix(0.4); }, 140);
    },

    /* a small sound on top of the music; never while the music is off or the page is hidden */
    cue: function (name) {
      var c = CUES[name], stamp = Date.now();
      if (this.mode !== 'webaudio' || !this.on || !c || this.ctx.state !== 'running') return;
      if (stamp - (this.lastCue[name] || 0) < c.rest * 1000) return;
      this.lastCue[name] = stamp;
      var at = this.ctx.currentTime + 0.02;
      var shift = Math.pow(2, SCENES[this.scene].key / 12);
      for (var k = 0; k < c.notes.length; k++) this.strike(c.notes[k] * shift, at + k * c.gap, c.peak, c.decay, c.sound);
    },

    /* one struck note built from a few sine waves; it dies away by itself */
    strike: function (freq, when, peak, decay, sound) {
      var ctx = this.ctx, out = this.cues;
      sound.forEach(function (p) {
        var osc = ctx.createOscillator(), g = ctx.createGain(), end = when + decay * p[2];
        osc.frequency.value = freq * p[0];
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(peak * p[1], when + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(g);
        g.connect(out);
        osc.start(when);
        osc.stop(end + 0.05);
      });
    },

    startElements: function () {
      this.mode = 'element';
      for (var k = 0; k < TRACKS.length; k++) {
        var a = new Audio(TRACKS[k].file);
        a.loop = true;
        a.preload = k === 0 ? 'auto' : 'metadata';
        a.volume = 0;
        this.els.push(a);
      }
      this.crossElements(this.wanted);
    },

    crossElements: function (to) {
      var self = this, from = this.current, target = this.els[to];
      if (!target || to === from) return;
      try { target.currentTime = 0; } catch (e) {}
      var p = target.play();
      if (p && p.catch) p.catch(function () {});
      this.current = to;
      var steps = 30, n = 0, dur = from < 0 ? 1500 : FADE * 1000;
      var start = this.els.map(function (e) { return e.volume; });
      clearInterval(this.fadeTimer);
      this.fadeTimer = setInterval(function () {
        n++;
        var t = Math.min(1, n / steps);
        self.els.forEach(function (e, k) {
          var goal = k === to ? VOLUME : 0;
          e.volume = Math.max(0, Math.min(1, start[k] + (goal - start[k]) * t));
          if (t === 1 && k !== to) e.pause();
        });
        if (t === 1) clearInterval(self.fadeTimer);
      }, dur / steps);
    },

    startSingle: function () {
      if (this.ctx && this.ctx.close) { try { this.ctx.close(); } catch (e) {} }
      this.mode = 'single';
      var a = new Audio(TRACKS[0].file);
      a.loop = true;
      a.volume = VOLUME;
      this.els = [a];
      this.current = 0;
      if (this.on) { var p = a.play(); if (p && p.catch) p.catch(function () {}); }
    },

    switchTo: function (i) {
      this.wanted = i;
      if (i === this.current || this.mode === 'single' || !this.mode) return;
      var self = this;
      if (this.mode === 'webaudio') {
        this.load(i).then(function () {
          if (self.wanted !== i) return;
          self.play(i);
          self.prepare(i);
        }).catch(function () {});
      } else {
        this.crossElements(i);
      }
    },

    setOn: function (on) {
      this.on = on;
      if (this.mode === 'webaudio' && this.ctx) {
        if (on) this.ctx.resume(); else this.ctx.suspend();
        return;
      }
      var cur = this.els[this.mode === 'single' ? 0 : this.current];
      if (!cur) return;
      if (on) { var p = cur.play(); if (p && p.catch) p.catch(function () {}); }
      else cur.pause();
    },

    pageHidden: function (hidden) {
      if (!this.mode) return;
      if (hidden) {
        if (this.mode === 'webaudio' && this.ctx) this.ctx.suspend();
        else this.els.forEach(function (e) { e.pause(); });
      } else if (this.on) {
        this.setOn(true);
      }
    }
  };

  window.weddingMusic = Music; // handy for checking in the browser console

  /* which part of the page is in the middle of the screen, and how fast the guest is moving */
  var zones = document.querySelectorAll('[data-music]');
  function sceneAtCentre() {
    var mid = window.innerHeight / 2;
    for (var k = 0; k < zones.length; k++) {
      var r = zones[k].getBoundingClientRect();
      if (r.top <= mid && r.bottom >= mid) return zones[k].getAttribute('data-music');
    }
    return null;
  }
  function checkScene() {
    if (!Music.mode || Music.mode === 'single') return;
    var name = sceneAtCentre();
    if (name && name !== Music.scene) Music.enterScene(name);
  }
  var lastY = 0, lastT = 0;
  function scrollSpeed() {
    var y = window.pageYOffset, t = Date.now();
    // pixels per ms; the gap is capped so the first movement after a pause still counts
    var speed = Math.abs(y - lastY) / Math.min(100, Math.max(16, t - lastT));
    lastY = y;
    lastT = t;
    return speed;
  }

  /* ---------- scroll effects ---------- */
  var timeline = byId('timeline');
  var tlFill = byId('tl-fill');
  function updateTimeline() {
    if (!timeline || !tlFill) return;
    var r = timeline.getBoundingClientRect();
    var p = (window.innerHeight * 0.7 - r.top) / r.height;
    p = Math.max(0, Math.min(1, p));
    tlFill.style.transform = 'scaleY(' + p.toFixed(3) + ')';
  }

  var sprigs = document.querySelectorAll('.sprig');
  function updateParallax() {
    var vh = window.innerHeight;
    each(sprigs, function (el) {
      var host = el.parentElement.getBoundingClientRect();
      if (host.bottom < -200 || host.top > vh + 200) return;
      var depth = parseFloat(el.getAttribute('data-depth')) || 1;
      var off = (host.top + host.height / 2 - vh / 2) * -0.18 * depth;
      el.style.setProperty('--py', off.toFixed(1) + 'px');
    });
  }

  var ticking = false;
  function frame() {
    ticking = false;
    updateTimeline();
    if (!lite) updateParallax();
    if (opened) { checkScene(); Music.motion(scrollSpeed()); }
  }
  function onScroll() {
    if (!ticking) { ticking = true; window.requestAnimationFrame(frame); }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  /* ---------- reveal, watercolour bloom, names ---------- */
  function initObservers() {
    var reveals = document.querySelectorAll('.reveal');
    var sections = document.querySelectorAll('.section');
    var names = document.querySelectorAll('.write');
    if (!('IntersectionObserver' in window)) {
      each(reveals, function (el) { el.classList.add('in'); });
      each(sections, function (el) { el.classList.add('bloom'); });
      each(names, function (el) { el.classList.add('go'); });
      return;
    }
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
    each(reveals, function (el) { revealIO.observe(el); });

    var bloomIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('bloom'); bloomIO.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    each(sections, function (el) { bloomIO.observe(el); });

    var nameIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('go'); nameIO.unobserve(e.target); }
      });
    }, { threshold: 0.6 });
    each(names, function (el) { nameIO.observe(el); });
  }

  /* ---------- petals ---------- */
  // Each petal falls on its own and is also carried by the scroll, a little slower than the page
  // (bigger petals are nearer, so they move more), so they feel like they're in the air, not on the glass.
  var petals = [];
  var petalScroll = 0, petalTime = 0;

  function startPetals() {
    if (lite) return;
    var layer = byId('petals');
    if (!layer) return;
    var n = window.innerWidth < 600 ? 9 : 14;
    var big = window.innerWidth >= 1200 ? 1.6 : 1; // wider screens get bigger petals
    var vh = window.innerHeight;
    for (var k = 0; k < n; k++) {
      var near = Math.random(); // 0 = far and small, 1 = near and big
      var size = (14 + near * 12) * big;
      var el = document.createElement('div');
      el.className = 'petal';
      el.style.setProperty('--size', size.toFixed(0) + 'px');
      el.style.setProperty('--sway', (4 + Math.random() * 5).toFixed(1) + 's');
      el.innerHTML = '<svg viewBox="0 0 40 40"><use href="#flower" width="40" height="40"></use></svg>';
      layer.appendChild(el);
      petals.push({
        el: el,
        size: size,
        x: Math.random(),                          // across the screen, 0 to 1
        y: Math.random() * vh,
        fall: vh / (14 + Math.random() * 12),      // px per second: crosses the screen in 14-26 s
        drift: (Math.random() - 0.5) * 8,          // px per second sideways
        turn: (Math.random() - 0.5) * 30,          // degrees per second
        rot: Math.random() * 360,
        depth: 0.55 + near * 0.35                  // share of the scroll it follows
      });
    }
    petalScroll = window.pageYOffset;
    petalTime = 0;
    window.requestAnimationFrame(petalFrame);
  }

  function petalFrame(t) {
    var dt = petalTime ? Math.min(0.05, (t - petalTime) / 1000) : 0; // capped so a hidden tab doesn't jump
    petalTime = t;
    var y = window.pageYOffset;
    var moved = y - petalScroll;
    petalScroll = y;
    var vw = window.innerWidth, vh = window.innerHeight;
    each(petals, function (p) {
      var m = p.size + 30;
      var span = vh + m * 2;
      var ny = p.y + p.fall * dt - moved * p.depth;
      // off one edge: come back in at the other, somewhere new
      if (ny > vh + m || ny < -m) {
        ny = ((ny + m) % span + span) % span - m;
        p.x = Math.random();
      }
      p.y = ny;
      p.x += p.drift * dt / vw;
      if (p.x < -0.05) p.x += 1.1;
      if (p.x > 1.05) p.x -= 1.1;
      p.rot += p.turn * dt;
      p.el.style.transform = 'translate3d(' + (p.x * vw).toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) rotate(' + p.rot.toFixed(1) + 'deg)';
    });
    window.requestAnimationFrame(petalFrame);
  }

  /* ---------- cover: tap to open ---------- */
  var cover = byId('cover');
  var musicBtn = byId('music-btn');
  var opened = false;

  function goldDust() {
    var layer = cover.querySelector('.dust-layer');
    if (!layer) return;
    var n = lite ? 14 : 44;
    for (var k = 0; k < n; k++) {
      var d = document.createElement('i');
      d.className = 'dust';
      var ang = Math.random() * Math.PI * 2;
      var dist = 50 + Math.random() * 170;
      d.style.setProperty('--x', (Math.cos(ang) * dist).toFixed(0) + 'px');
      d.style.setProperty('--y', (Math.sin(ang) * dist * 0.5 + 140 + Math.random() * 200).toFixed(0) + 'px');
      d.style.setProperty('--s', (3 + Math.random() * 5).toFixed(1) + 'px');
      d.style.setProperty('--d', (1.6 + Math.random() * 1.2).toFixed(2) + 's');
      d.style.animationDelay = (Math.random() * 0.3).toFixed(2) + 's';
      layer.appendChild(d);
    }
  }

  function openInvite() {
    if (opened) return;
    opened = true;
    Music.begin();
    goldDust();
    cover.classList.add('opening');
    body.classList.remove('locked');
    window.scrollTo(0, 0);
    if (musicBtn) musicBtn.classList.add('show');
    setTimeout(function () { cover.classList.add('gone'); }, 2300);
    setTimeout(function () {
      initObservers();
      startPetals();
      onScroll();
    }, 900);
  }

  if (cover) {
    cover.addEventListener('click', openInvite);
    var openBtn = byId('open-btn');
    if (openBtn) {
      openBtn.addEventListener('click', function (e) { e.stopPropagation(); openInvite(); });
      try { openBtn.focus({ preventScroll: true }); } catch (e) {}
    }
  } else {
    body.classList.remove('locked');
    initObservers();
  }

  /* ---------- music button & leaving the page ---------- */
  if (musicBtn) {
    musicBtn.addEventListener('click', function () {
      var on = musicBtn.getAttribute('aria-pressed') !== 'true';
      musicBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      musicBtn.setAttribute('aria-label', on ? 'Music on' : 'Music off');
      Music.setOn(on);
    });
  }
  document.addEventListener('visibilitychange', function () { Music.pageHidden(document.hidden); });
  window.addEventListener('pagehide', function () { Music.pageHidden(true); });

  /* ---------- countdown ---------- */
  var cd = { d: byId('cd-days'), h: byId('cd-hours'), m: byId('cd-mins'), s: byId('cd-secs') };
  var cdBoxes = byId('countdown-boxes');
  var married = byId('just-married');
  var cdTimer = null;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tick() {
    var diff = WEDDING - Date.now();
    if (diff <= 0) {
      if (cdBoxes) cdBoxes.hidden = true;
      if (married) married.hidden = false;
      clearInterval(cdTimer);
      return;
    }
    var s = Math.floor(diff / 1000);
    cd.d.textContent = String(Math.floor(s / 86400));
    cd.h.textContent = pad(Math.floor((s % 86400) / 3600));
    cd.m.textContent = pad(Math.floor((s % 3600) / 60));
    cd.s.textContent = pad(s % 60);
    if (Music.scene === 'countdown') Music.cue('tick');
  }
  if (cd.d) { tick(); cdTimer = setInterval(tick, 1000); }

  /* ---------- add to calendar: Google Calendar on Android, calendar file elsewhere ---------- */
  var cal = byId('add-cal');
  if (cal && /Android/i.test(navigator.userAgent)) {
    cal.removeAttribute('download');
    cal.href = 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent('Wedding of Josh & Anaika') +
      '&dates=20270109T053000Z/20270109T073000Z' +
      '&location=' + encodeURIComponent('St. Thomas Marthoma Church, Karukachal') +
      '&details=' + encodeURIComponent('Holy Matrimony at 11.00 AM. Reception & lunch to follow at St. Ignatius Jacobite Syrian Church Parish Hall, Pongamthanam.');
    cal.target = '_blank';
    cal.rel = 'noopener';
  }

  /* ---------- photo gallery ---------- */
  var MAX_PHOTOS = 30;
  var PHOTO_SECONDS = 4;    // how long each photo stays before the gallery slides on by itself
  var gallery = byId('gallery');
  var dotsWrap = byId('dots');
  if (gallery && dotsWrap) {
    var photos, dots, nearest = 0, autoAt = 0, restUntil = 0;
    var gTick = false;
    var updateGallery = function () {
      gTick = false;
      var g = gallery.getBoundingClientRect();
      var mid = g.left + g.width / 2, best = 0, bestD = Infinity;
      each(photos, function (p, k) {
        var r = p.getBoundingClientRect();
        var d = Math.abs(r.left + r.width / 2 - mid);
        if (d < bestD) { bestD = d; best = k; }
      });
      nearest = best;
      each(photos, function (p, k) { p.classList.toggle('is-active', k === best); });
      each(dots, function (dot, k) { dot.classList.toggle('on', k === best); });
    };
    var overflowing = function () { return gallery.scrollWidth > gallery.clientWidth + 1; };
    var rebuildGallery = function () {
      photos = gallery.querySelectorAll('.photo');
      dotsWrap.innerHTML = '';
      each(photos, function () { dotsWrap.appendChild(document.createElement('i')); });
      dots = dotsWrap.querySelectorAll('i');
      dotsWrap.hidden = !overflowing();
      updateGallery();
    };
    gallery.addEventListener('scroll', function () {
      if (!gTick) { gTick = true; window.requestAnimationFrame(updateGallery); }
    }, { passive: true });
    window.addEventListener('resize', rebuildGallery);
    rebuildGallery();

    /* photos named images/photo-1.jpg, photo-2.jpg and so on appear by themselves, in number order */
    var loadPhoto = function (n) {
      if (n > MAX_PHOTOS) return;
      var img = new Image();
      img.alt = 'Josh and Anaika';
      img.onload = function () {
        if (n === 1) gallery.innerHTML = ''; // the first real photo replaces the placeholders
        var fig = document.createElement('figure');
        fig.className = 'photo';
        fig.appendChild(img);
        gallery.appendChild(fig);
        rebuildGallery();
        loadPhoto(n + 1);
      };
      img.src = 'images/photo-' + n + '.jpg';
    };
    if ('IntersectionObserver' in window) {
      var nearGallery = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) { nearGallery.disconnect(); loadPhoto(1); }
      }, { rootMargin: '1000px' });
      nearGallery.observe(gallery);
    } else {
      loadPhoto(1);
    }

    /* the gallery slides on by itself while on screen, and waits whenever a guest touches it */
    ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown'].forEach(function (name) {
      gallery.addEventListener(name, function () {
        restUntil = Date.now() + 8000;
        autoAt = nearest;
      }, { passive: true });
    });
    setInterval(function () {
      if (lite || document.hidden || !opened || Date.now() < restUntil || !overflowing()) return;
      var r = gallery.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      autoAt = (autoAt + 1) % photos.length;
      var p = photos[autoAt];
      gallery.scrollTo({ left: p.offsetLeft - (gallery.clientWidth - p.offsetWidth) / 2, behavior: 'smooth' });
    }, PHOTO_SECONDS * 1000);
  }

  updateTimeline();
})();
