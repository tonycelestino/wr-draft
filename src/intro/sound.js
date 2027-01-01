// Som da abertura, sintetizado na hora: nenhum arquivo para baixar.
// Os tempos são os do intro.css (choque em 0,8 s). Quem recebe um contexto pronto só desenha o som nele.
function introScore(ctx) {
  var rate = ctx.sampleRate;
  function noise(seconds, shape) {
    var buf = ctx.createBuffer(2, rate * seconds, rate);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (shape ? shape(i / d.length) : 1);
    }
    return buf;
  }
  var air = noise(1);
  var master = ctx.createGain();
  var glue = ctx.createDynamicsCompressor();
  var hall = ctx.createConvolver();
  var wet = ctx.createGain();
  master.gain.value = 0.55;
  glue.threshold.value = -14;
  glue.ratio.value = 5;
  glue.attack.value = 0.004;
  wet.gain.value = 0.5;
  hall.buffer = noise(1.8, function (x) { return Math.pow(1 - x, 3.2); });
  hall.connect(wet).connect(master);
  master.connect(glue).connect(ctx.destination);

  function voice(at, length, peak, rise, from, to, echo) {
    var g = ctx.createGain();
    var p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + rise);
    g.gain.setTargetAtTime(0, at + rise, (length - rise) / 4);
    if (p.pan) {
      p.pan.setValueAtTime(from, at);
      p.pan.linearRampToValueAtTime(to, at + length);
    }
    g.connect(p).connect(master);
    if (echo) { var s = ctx.createGain(); s.gain.value = echo; p.connect(s).connect(hall); }
    return g;
  }
  // Ar: ruído por um filtro que varre de f0 a f1
  function sweep(at, length, peak, rise, f0, f1, q, from, to, echo) {
    var src = ctx.createBufferSource();
    var band = ctx.createBiquadFilter();
    src.buffer = air;
    src.loop = true;
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(f0, at);
    band.frequency.exponentialRampToValueAtTime(f1, at + length);
    src.connect(band).connect(voice(at, length, peak, rise, from, to, echo));
    src.start(at, Math.random() * 0.5);
    src.stop(at + length * 1.5);
  }
  function tone(at, length, peak, rise, f0, f1, pan, echo, type) {
    var osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, at + Math.min(length, 0.35));
    osc.connect(voice(at, length, peak, rise, pan, pan, echo));
    osc.start(at);
    osc.stop(at + length * 1.5);
  }

  var cues = [
    // Os dois riscos de luz descem, um em cada ouvido
    [0, function (t) {
      sweep(t, 0.4, 0.5, 0.26, 700, 4200, 1.6, -0.9, -0.5, 0.3);
      sweep(t, 0.4, 0.5, 0.26, 800, 4800, 1.6, 0.9, 0.5, 0.3);
      tone(t, 0.42, 0.05, 0.26, 1760, 587, -0.7, 0.5);
      tone(t, 0.42, 0.05, 0.26, 2093, 698, 0.7, 0.5);
    }],
    // Pinceladas longas, depois as curtas
    [0.25, function (t) {
      sweep(t, 0.34, 0.8, 0.05, 2600, 650, 1.1, -0.7, -0.35, 0.2);
      sweep(t + 0.015, 0.34, 0.8, 0.05, 3000, 760, 1.1, 0.7, 0.35, 0.2);
    }],
    [0.54, function (t) {
      sweep(t, 0.27, 0.8, 0.2, 800, 4200, 1.2, -0.4, 0, 0.2);
      sweep(t + 0.01, 0.27, 0.8, 0.2, 900, 4700, 1.2, 0.4, 0, 0.2);
    }],
    // O choque: peso embaixo, latão em cima, e um acorde aberto que fica no ar
    [0.8, function (t) {
      tone(t, 0.95, 1, 0.006, 130, 41, 0, 0.1);
      tone(t, 0.3, 0.35, 0.004, 260, 82, 0, 0.1, 'triangle');
      sweep(t, 0.3, 0.9, 0.004, 900, 180, 0.7, 0, 0, 0.5);
      [[587, 0.11, 1.5], [880, 0.08, 1.3], [1403, 0.05, 1], [2217, 0.035, 0.8], [3340, 0.022, 0.55]].forEach(function (b, i) {
        tone(t, b[2], b[1], 0.005, b[0], b[0], i % 2 ? 0.3 : -0.3, 0.9);
      });
      [[146.8, -0.4], [220, 0.4], [293.7, -0.2], [329.6, 0.2]].forEach(function (n) {
        tone(t, 1.9, 0.07, 0.18, n[0], n[0], n[1], 0.6, 'triangle');
      });
    }],
  ];
  // Uma nota leve por letra do nome
  [587.3, 659.3, 880, 987.8, 1174.7, 1318.5, 1760].forEach(function (f, i) {
    cues.push([1.02 + i * 0.045, function (t) { tone(t, 0.6, 0.06, 0.006, f, f, i / 5 - 0.6, 0.9); }]);
  });

  return {
    // at: instante do contexto em que a animação começou; o que já passou não toca
    intro: function (at, elapsed) {
      cues.forEach(function (c) { if (c[0] >= elapsed - 0.03) c[1](Math.max(at + c[0], ctx.currentTime)); });
    },
    // A lâmina corta e cada metade vai para o seu lado
    cut: function (t) {
      sweep(t, 0.3, 0.3, 0.02, 5200, 9500, 3, 0, 0, 0.6);
      tone(t, 0.7, 0.05, 0.006, 2349, 2489, -0.2, 0.9);
      tone(t, 0.6, 0.035, 0.006, 3520, 3729, 0.2, 0.9);
      sweep(t + 0.16, 0.62, 0.85, 0.24, 500, 2600, 0.9, -0.1, -1, 0.3);
      sweep(t + 0.16, 0.62, 0.85, 0.24, 560, 2900, 0.9, 0.1, 1, 0.3);
      tone(t + 0.3, 0.7, 0.5, 0.03, 90, 44, 0, 0.1);
    },
  };
}

// Ao vivo: toca se o navegador deixar; senão espera um gesto, sem atrasar a imagem
function introSound() {
  var Ctx = window.AudioContext || window.webkitAudioContext;
  var clock = document.getElementById('intro-end');
  var ctx, score, cutAt = 0, begun = false;
  if (!Ctx) return null;
  function play() {
    if (!ctx || ctx.state !== 'running' || begun) return;
    begun = true;
    score = introScore(ctx);
    if (cutAt) {
      if (performance.now() - cutAt < 250) score.cut(ctx.currentTime + 0.01);
      return;
    }
    // A hora certa é a da própria animação, que pode ter começado depois da página
    var anim = clock.getAnimations && clock.getAnimations()[0];
    var elapsed = anim ? (anim.currentTime || 0) / 1000 : 9;
    score.intro(ctx.currentTime - elapsed, elapsed);
  }
  function unlock() {
    try { if (ctx && ctx.state !== 'running') ctx.resume().then(play, function () {}); } catch (e) { /* segue mudo */ }
  }
  try {
    // Mistura com a música que estiver tocando e respeita a chave de silencioso
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    ctx = new Ctx();
  } catch (e) { return null; }
  if (ctx.state === 'running') play();
  else unlock();
  return {
    unlock: unlock,
    cut: function () {
      cutAt = performance.now();
      if (score) score.cut(ctx.currentTime + 0.01);
    },
    // Deixa o eco terminar antes de soltar o áudio do aparelho
    end: function () { setTimeout(function () { ctx.close().catch(function () {}); }, 1800); },
  };
}
