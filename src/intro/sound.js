// Som da abertura, sintetizado na hora: nenhum arquivo para baixar.
// Trilha de trailer: tensão, um respiro de silêncio, o choque, e um acorde que se resolve quando a tela abre.
// Os tempos são os do intro.css (choque em 0,8 s). Quem recebe um contexto pronto só desenha o som nele.
function introScore(ctx) {
  var HIT = 0.8;
  var rate = ctx.sampleRate;
  function buffer(seconds, fill) {
    var buf = ctx.createBuffer(2, rate * seconds, rate);
    for (var c = 0; c < 2; c++) fill(buf.getChannelData(c));
    return buf;
  }
  var air = buffer(1.5, function (d) { for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  // Sala enorme e escura: o eco perde o brilho enquanto morre
  var room = buffer(3.4, function (d) {
    for (var i = 0, low = 0; i < d.length; i++) {
      var x = i / d.length;
      low += (Math.random() * 2 - 1 - low) * (0.05 + 0.6 * Math.pow(1 - x, 4));
      d[i] = low * Math.pow(1 - x, 2.6) * Math.min(1, i / (rate * 0.012));
    }
  });

  var master = ctx.createGain();
  var glue = ctx.createDynamicsCompressor();
  var hall = ctx.createConvolver();
  var wet = ctx.createGain();
  // Saturação: dá corpo ao grave, para ele existir também no alto-falante pequeno do tablet
  var drive = ctx.createWaveShaper();
  var curve = new Float32Array(1025);
  for (var k = 0; k < 1025; k++) curve[k] = Math.tanh((k / 512 - 1) * 2.6) * 0.8;
  drive.curve = curve;
  drive.connect(master);
  master.gain.value = 0.5;
  glue.threshold.value = -12;
  glue.knee.value = 8;
  glue.ratio.value = 6;
  glue.attack.value = 0.006;
  glue.release.value = 0.22;
  wet.gain.value = 0.9;
  hall.buffer = room;
  hall.connect(wet).connect(master);
  // Volume final: presente, sem assustar quem abre o app
  var level = ctx.createGain();
  level.gain.value = 0.68;
  master.connect(glue).connect(level).connect(ctx.destination);

  // Envelope + lugar no estéreo. o: peak, rise, hold, fall, from, to, echo, out
  function voice(t, o) {
    var g = ctx.createGain();
    var p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    var top = t + o.rise + (o.hold || 0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.peak, t + o.rise);
    g.gain.setTargetAtTime(0, top, o.fall / 4);
    if (p.pan) {
      p.pan.setValueAtTime(o.from || 0, t);
      p.pan.linearRampToValueAtTime(o.to === undefined ? o.from || 0 : o.to, top + o.fall * 0.5);
    }
    g.connect(p).connect(o.out || master);
    if (o.echo) { var s = ctx.createGain(); s.gain.value = o.echo; p.connect(s).connect(hall); }
    return { node: g, end: top + o.fall * 1.6 };
  }
  // Ar: ruído por um filtro que varre de f0 a f1 no tempo de sweep
  function wind(t, f0, f1, sweep, q, o) {
    var src = ctx.createBufferSource();
    var band = ctx.createBiquadFilter();
    var v = voice(t, o);
    src.buffer = air;
    src.loop = true;
    band.type = o.type || 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(f0, t);
    band.frequency.exponentialRampToValueAtTime(f1, t + sweep);
    src.connect(band).connect(v.node);
    src.start(t, Math.random());
    src.stop(v.end);
  }
  function tone(t, f0, f1, glide, o) {
    var osc = ctx.createOscillator();
    var v = voice(t, o);
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + glide);
    osc.connect(v.node);
    osc.start(t);
    osc.stop(v.end);
  }
  // Naipe: serras desafinadas entre si, por um filtro que abre e fecha
  function section(t, notes, dark, bright, open, o) {
    var v = voice(t, o);
    var low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.Q.value = 0.8;
    low.frequency.setValueAtTime(dark, t);
    low.frequency.exponentialRampToValueAtTime(bright, t + open);
    low.frequency.setTargetAtTime(dark, t + open, o.fall / 3);
    low.connect(v.node);
    notes.forEach(function (f) {
      [-9, 0, 8].forEach(function (cents) {
        var osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = cents;
        osc.connect(low);
        osc.start(t);
        osc.stop(v.end);
      });
    });
  }
  // Tambor de guerra: pele, corpo e sala
  function drum(t, size, peak) {
    tone(t, 150 * size, 38 * size, 0.16, { peak: peak, rise: 0.003, fall: 1.1, echo: 0.35, out: drive });
    tone(t, 330 * size, 74 * size, 0.07, { peak: peak * 0.5, rise: 0.002, fall: 0.32, echo: 0.5, out: drive, type: 'triangle' });
    wind(t, 2600 * size, 160, 0.16, 0.5, { peak: peak * 0.9, rise: 0.002, fall: 0.26, echo: 0.8, type: 'lowpass' });
  }

  // [tempo, toca(instante), atraso tolerado]
  var cues = [
    // Tensão: um ar que cresce e um grave que sobe, cortados um instante antes do choque
    [0, function (t, hit) {
      var left = hit - 0.05 - t;
      if (left < 0.15) return;
      wind(t, 240, 7000, left, 0.7, { peak: 0.34, rise: left, fall: 0.05, from: -0.3, to: 0.3, echo: 0.25 });
      section(t, [36.7, 73.4, 77.8], 90, 900, left, { peak: 0.16, rise: left, fall: 0.06, echo: 0.2 });
      tone(t, 220, 880, left, { peak: 0.035, rise: left, fall: 0.06, from: -0.5, echo: 0.7 });
      tone(t, 233, 932, left, { peak: 0.035, rise: left, fall: 0.06, from: 0.5, echo: 0.7 });
    }, 0.4],
    // Pinceladas longas: duas lâminas passam, uma de cada lado, com peso por baixo
    [0.2, function (t) {
      [-1, 1].forEach(function (side) {
        wind(t, 3400 + side * 200, 420, 0.34, 1, { peak: 0.75, rise: 0.09, fall: 0.3, from: side, to: side * 0.3, echo: 0.3 });
        wind(t, 420, 110, 0.34, 0.9, { peak: 0.8, rise: 0.08, fall: 0.3, from: side * 0.8, to: side * 0.3 });
      });
    }],
    // As curtas sobem para o meio
    [0.54, function (t) {
      [-1, 1].forEach(function (side) {
        wind(t, 500, 4600 + side * 300, 0.2, 1, { peak: 0.6, rise: 0.17, fall: 0.07, from: side * 0.5, to: 0, echo: 0.2 });
      });
    }],
    // O choque
    [HIT, function (t) {
      drum(t, 1, 1);
      tone(t + 0.02, 74, 30, 0.9, { peak: 0.7, rise: 0.02, fall: 1.4, out: drive });
      // Metais graves de trailer: ré em oitavas e quinta
      section(t, [36.7, 73.4, 110, 146.8], 130, 1700, 0.07, { peak: 0.4, rise: 0.02, hold: 0.12, fall: 1.25, echo: 0.4, out: drive });
      // Cordas e coro distantes: ré menor com nona, ainda sem resolver
      section(t, [293.7, 349.2, 440, 659.3], 300, 2100, 0.5, { peak: 0.045, rise: 0.4, hold: 0.4, fall: 1.9, echo: 1 });
      // A moldura de latão: bigorna com parciais tortas
      [[415, 0.1, 1.9], [643, 0.085, 1.7], [1127, 0.06, 1.4], [1789, 0.04, 1.1], [2671, 0.028, 0.8], [3917, 0.016, 0.6]].forEach(function (b, i) {
        tone(t, b[0], b[0] * 0.997, 1, { peak: b[1], rise: 0.002, fall: b[2], from: i % 2 ? 0.45 : -0.45, echo: 1 });
      });
      // Estilhaços de luz que se espalham
      for (var i = 0; i < 9; i++) {
        var f = [1174.7, 1760, 2349.3, 2637][i % 4] * (i > 4 ? 2 : 1);
        tone(t + 0.1 + i * 0.07 + Math.random() * 0.04, f, f, 0, { peak: 0.014, rise: 0.004, fall: 0.5, from: Math.random() * 1.8 - 0.9, echo: 1 });
      }
    }],
    // Segundo tambor, mais longe, enquanto o nome aparece
    [1.3, function (t) { drum(t, 0.8, 0.3); }],
  ];

  return {
    // at: instante do contexto em que a animação começou; o que já passou não toca
    intro: function (at, elapsed) {
      cues.forEach(function (c) { if (c[0] >= elapsed - (c[2] || 0.03)) c[1](Math.max(at + c[0], ctx.currentTime), at + HIT); });
    },
    // A lâmina corta, as metades se abrem e a harmonia vira para o maior
    cut: function (t) {
      wind(t, 3800, 10500, 0.22, 2.2, { peak: 0.3, rise: 0.015, fall: 0.3, echo: 0.9 });
      [[2093, 0.035], [3143, 0.03], [4421, 0.022], [6007, 0.012]].forEach(function (b, i) {
        tone(t, b[0], b[0] * 1.04, 0.3, { peak: b[1], rise: 0.003, fall: 1, from: i % 2 ? 0.4 : -0.4, echo: 1 });
      });
      [-1, 1].forEach(function (side) {
        wind(t + 0.12, 260, 2400 + side * 150, 0.4, 0.8, { peak: 0.75, rise: 0.27, fall: 0.5, from: side * 0.05, to: side, echo: 0.35 });
        wind(t + 0.12, 90, 320, 0.4, 0.8, { peak: 0.9, rise: 0.25, fall: 0.5, from: side * 0.05, to: side * 0.8 });
      });
      var open = t + 0.34;
      drum(open, 0.85, 0.8);
      tone(open, 62, 28, 1, { peak: 0.6, rise: 0.02, fall: 1.9, out: drive });
      section(open, [36.7, 73.4, 110, 146.8], 130, 1100, 0.12, { peak: 0.24, rise: 0.04, hold: 0.25, fall: 1.9, echo: 0.5, out: drive });
      section(open, [293.7, 370, 440, 587.3, 880], 400, 3200, 0.3, { peak: 0.06, rise: 0.14, hold: 0.35, fall: 2, echo: 1 });
    },
  };
}

// Ao vivo: toca se o navegador deixar; senão espera um gesto, sem atrasar a imagem
function introSound() {
  var Ctx = window.AudioContext || window.webkitAudioContext;
  var clock = document.getElementById('intro-end');
  var ctx, score, cutAt = 0, begun = false, started = false;
  if (!Ctx) return null;
  function play() {
    if (!ctx || ctx.state !== 'running' || begun || !(started || cutAt)) return;
    begun = true;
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
    // Preparado antes de a animação andar: montar o eco leva alguns quadros
    score = introScore(ctx);
  } catch (e) { return null; }
  unlock();
  return {
    unlock: unlock,
    start: function () { started = true; play(); },
    cut: function () {
      cutAt = performance.now();
      if (begun) score.cut(ctx.currentTime + 0.01);
      else play();
    },
    // Deixa o eco terminar antes de soltar o áudio do aparelho
    end: function () { setTimeout(function () { ctx.close().catch(function () {}); }, 4200); },
  };
}
