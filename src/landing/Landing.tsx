import { useEffect, useMemo, useRef, useState } from 'react';
import { assetIcon, cachedMeta, champIcon, fetchMeta, fmtDate, LANES, RANKS } from '../data';
import type { Meta } from '../types';
import { LaneIcon } from '../components/Icons';
import { buildDemo, type Demo } from './demo';
import './engine/scrollcraft.js';
import './landing.css';
import dSky from './art/hero/d-sky.webp';
import dCity from './art/hero/d-city.webp';
import dFg from './art/hero/d-fg.webp';
import mSky from './art/hero/m-sky.webp';
import mCity from './art/hero/m-city.webp';
import mFg from './art/hero/m-fg.webp';
import veeBlue from './art/vee-blue.svg';
import veePink from './art/vee-pink.svg';
import type { World } from './gl/world';
import relicHi from '../assets/relic-hi.bin?url';
import relicLo from '../assets/relic-lo.bin?url';

declare global {
  interface Window {
    ScrollCraft: { mount: (root: Element) => { layout: () => void; destroy: () => void } };
  }
}

const STEPS = [0.1, 0.25, 0.4, 0.55, 0.7];
const ROW = 68;
const ROW_SHORT = 50;

/** Os três passos do ato "Como funciona": cada um ocupa um trecho da rolagem. */
const HOW = [
  { cue: '0.03 0.21', tick: 'Rota', title: 'Diga sua rota.', text: 'Barão, Selva, Meio, Dragão ou Suporte. O ranking muda de uma para a outra.' },
  { cue: '0.23 0.41', tick: 'Picks', title: 'Marque os picks.', text: 'Aliados, inimigos e bans, na ordem em que aparecem na sua tela.' },
  { cue: '0.43 0.61', tick: 'Escolha', title: 'Faça a escolha.', text: 'O melhor campeão para aquele draft, com o motivo escrito ao lado.' },
  { cue: '0.63 0.81', tick: 'Estratégia', title: 'Leve a estratégia.', text: 'Build, runas e um plano de jogo escrito para aquele draft.' },
  { cue: '0.83 1', tick: 'Victory', title: 'Victory.', text: 'O resto é com você. Entre na partida sabendo o que fazer.' },
];

const Wordmark = () => (
  <span className="wordmark"><img src="./icons/logo.svg" alt="" /><span><b>WR</b>Draft</span></span>
);

/** Uma camada da pintura: versão deitada para telas largas, em pé para telas altas. */
const Plate = ({ wide, tall, soft }: { wide: string; tall: string; soft?: boolean }) => (
  <picture>
    <source media="(max-aspect-ratio: 1/1)" srcSet={tall} />
    <img className={soft ? 'is-soft' : 'is-sharp'} src={wide} alt="" decoding="async" />
  </picture>
);

/** Brasas subindo entre os planos. Para sozinho fora da tela. */
function useEmbers(active: boolean) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !active) return;
    const ctx = cv.getContext('2d')!;
    const tones = ['242,221,164', '245,83,159', '127,233,255'];
    const dots = Array.from({ length: 34 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.012 + Math.random() * 0.03, w: Math.random() * 6.28, c: tones[i % 3] }));
    let raf = 0, last = 0, on = true, w = 0, h = 0;
    const size = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * d; cv.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    const tick = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000) || 0; last = t;
      ctx.clearRect(0, 0, w, h);
      for (const p of dots) {
        p.y -= p.v * dt; p.w += dt * 1.4;
        if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(p.w * 2.1));
        ctx.fillStyle = `rgba(${p.c},${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc((p.x + Math.sin(p.w) * 0.012) * w, p.y * h, p.r, 0, 6.28);
        ctx.fill();
      }
      if (on) raf = requestAnimationFrame(tick);
    };
    size();
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting && !document.hidden;
      cancelAnimationFrame(raf);
      if (on) raf = requestAnimationFrame(tick);
    });
    io.observe(cv);
    addEventListener('resize', size);
    return () => { on = false; cancelAnimationFrame(raf); io.disconnect(); removeEventListener('resize', size); };
  }, [active]);
  return ref;
}

/** Progresso (0..1) de uma seção fixada, lido da rolagem; só re-renderiza quando o passo muda. */
function useStep(still: boolean) {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(still ? 6 : 0);
  useEffect(() => {
    const el = ref.current;
    if (!el || still) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      setStep(STEPS.filter((s) => p >= s).length + (p >= 0.78 ? 1 : 0));
    };
    const on = () => { raf ||= requestAnimationFrame(read); };
    addEventListener('scroll', on, { passive: true });
    read();
    return () => { removeEventListener('scroll', on); cancelAnimationFrame(raf); };
  }, [still]);
  return [ref, step] as const;
}

function DraftPanel({ meta, demo, step }: { meta: Meta; demo: Demo; step: number }) {
  const [short, setShort] = useState(() => matchMedia('(max-height: 560px)').matches);
  useEffect(() => {
    const mq = matchMedia('(max-height: 560px)');
    const on = () => setShort(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const row = short ? ROW_SHORT : ROW;
  const locked = Math.min(step, 5);
  const frame = demo.frames[locked];
  const place = new Map(frame.map((s, i) => [s.champ.id, { i, s }]));
  return (
    <div className="lp-panel hx" data-gl-slot="panel" data-tone={step > 5 ? 'gold' : locked > 0 ? 'pink' : 'cyan'} aria-label="Draft de demonstração">
      <div className="lp-panel__head">
        <span className="eyebrow">Demonstração · dados de {fmtDate(meta.statsDate).replace(/\.$/, '')}</span>
        <span className="lp-chip"><LaneIcon lane={demo.lane} size={16} />{LANES.find((l) => l.id === demo.lane)!.label}</span>
      </div>
      <h3 className="enemy">Inimigos</h3>
      <div className="slots slots--enemies">
        {demo.enemies.map((c, i) => (
          <div key={c.id} className={`slot ${i < locked ? 'slot--full lp-lock' : ''}`}>
            {i < locked && <><img src={champIcon(meta, c)} alt={c.name} /><span className="slot__name">{c.name}</span></>}
          </div>
        ))}
      </div>
      <h3>Melhores picks</h3>
      <div className="lp-rank" style={{ height: row * 3 }}>
        {demo.pool.map((c) => {
          const at = place.get(c.id);
          const i = at && at.i < 3 ? at.i : 3;
          const why = at?.s.reasons.find((r) => r.kind === 'good') ?? at?.s.reasons[0];
          return (
            <div key={c.id} className={`pick ${i === 0 ? 'pick--best' : ''}`} style={{ transform: `translate3d(0, ${i * row}px, 0)`, opacity: i < 3 ? 1 : 0 }} aria-hidden={i > 2}>
              <span className="pick__rank">{Math.min(i + 1, 3)}</span>
              <img src={champIcon(meta, c)} alt="" />
              <span className="pick__body">
                <span className="pick__name">{c.name}{at?.s.tier && <i className={`tier tier--${at.s.tier.replace('+', 'p')}`}>{at.s.tier}</i>}</span>
                <span className="pick__why">{why ? <em className={why.kind}>{why.text}</em> : <em>{at?.s.wr ? `${at.s.wr.toFixed(1)}% de vitória` : 'Opção fora do meta'}</em>}</span>
              </span>
              <span className="pick__score" key={at ? Math.round(at.s.score) : 0}>{at ? Math.round(at.s.score) : ''}</span>
            </div>
          );
        })}
        <span className={`scribble lp-scribble ${step > 5 ? 'is-on' : ''}`} aria-hidden="true">melhor pick!</span>
      </div>
    </div>
  );
}

/** Em que ponto da trilha a carta passa pelo centro: é o que decide para que lado ela se inclina. */
const at = (i: number) => ({ '--at': 0.3 + i * 0.2 }) as React.CSSProperties;

function Sheet({ meta, demo }: { meta: Meta; demo: Demo }) {
  const c = demo.winner;
  const b = c.builds.find((x) => x.lane === demo.lane) ?? c.builds[0];
  if (!b) return null;
  const order = b.skillPriority.map((n) => b.abilities[n - 1]).filter(Boolean);
  const threats = c.counters.map((id) => meta.champions[id]).filter(Boolean);
  return (
    <>
      <article className="lp-card hx" style={at(0)}>
        <h3>Build completa</h3>
        <div className="items">
          {b.final.map((s, i) => (
            <figure key={s + i}><img src={assetIcon('items', s)} alt="" loading="lazy" /><figcaption>{meta.items[s]?.name ?? s}</figcaption></figure>
          ))}
        </div>
        <p className="muted">A ordem de compra, as botas e as trocas para cada tipo de inimigo.</p>
      </article>
      <article className="lp-card hx" style={at(1)}>
        <h3>Runas e feitiços</h3>
        <div className="runes">
          {b.runes.map((r) => (
            <figure key={r} className={meta.runes[r]?.keystone ? 'key' : ''}><img src={assetIcon('runes', r)} alt="" loading="lazy" /><figcaption>{meta.runes[r]?.name ?? r}</figcaption></figure>
          ))}
          <span className="runes__sep" />
          {b.spells.map((s) => (
            <figure key={s} className="spell"><img src={assetIcon('spells', s)} alt="" loading="lazy" /><figcaption>{meta.spells[s]?.name ?? s}</figcaption></figure>
          ))}
        </div>
        <p className="muted">A página de runas inteira, pronta para copiar na seleção.</p>
      </article>
      {order.length > 0 && (
        <article className="lp-card hx" style={at(2)}>
          <h3>Habilidades</h3>
          <p className="prio">{order.map((n, i) => <span key={n}>{i > 0 && <i>›</i>}<b>{n}</b></span>)}</p>
          {b.skillOrder.length > 0 && (
            <div className="skills">
              {b.abilities.map((name, row) => (
                <div key={name} className="skills__row">
                  <span>{row + 1}</span>
                  {b.skillOrder.slice(0, 15).map((n, lvl) => <i key={lvl} className={n === row + 1 ? 'on' : ''} />)}
                </div>
              ))}
            </div>
          )}
          <p className="muted">O que maximizar primeiro e o que subir em cada nível, do 1 ao 15.</p>
        </article>
      )}
      {threats.length > 0 && (
        <article className="lp-card hx" data-tone="pink" style={at(3)}>
          <h3 className="enemy">Cuidado com</h3>
          <div className="faces">
            {threats.map((t) => <div key={t.id} className="lp-face"><img src={champIcon(meta, t)} alt="" loading="lazy" /><span>{t.name}</span></div>)}
          </div>
          <p className="muted">Quem leva a melhor no confronto direto, para você banir ou evitar.</p>
        </article>
      )}
    </>
  );
}

export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const [meta, setMeta] = useState<Meta | null>(cachedMeta);
  const demo = useMemo(() => (meta ? buildDemo(meta) : null), [meta]);
  const [draftRef, step] = useStep(still);
  const [gl, setGl] = useState(false);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const embers = useEmbers(!still && !gl);
  const api = useRef<{ layout: () => void; destroy: () => void } | null>(null);

  useEffect(() => {
    fetchMeta().then(setMeta, () => {});
  }, []);

  useEffect(() => {
    api.current = window.ScrollCraft.mount(root.current!);
    return () => api.current?.destroy();
  }, []);
  useEffect(() => {
    api.current?.layout();
  }, [demo]);

  // O mundo em 3D chega depois da primeira pintura e assume a cena; se o aparelho não der conta,
  // a página continua com a versão em camadas, que já está na tela.
  useEffect(() => {
    if (still || /[?&]gl=off/.test(location.search)) return;
    let dead = false;
    const drop = () => { world.current?.destroy(); world.current = null; setGl(false); };
    const boot = () => import('./gl/world').then(({ createWorld }) => {
      if (dead || !glCanvas.current || !root.current) return;
      try {
        world.current = createWorld({
          canvas: glCanvas.current, root: root.current,
          art: { wide: [dSky, dCity, dFg], tall: [mSky, mCity, mFg] },
          relic: { hi: relicHi, lo: relicLo },
          onReady: () => { if (!dead) setGl(true); },
          onLost: drop,
        });
      } catch { /* sem WebGL */ }
    }, () => {});
    const t = setTimeout(boot, 200);
    return () => { dead = true; clearTimeout(t); drop(); };
  }, [still]);
  useEffect(() => { world.current?.step(step); }, [step]);

  // Resposta sutil ao ponteiro: os planos se deslocam conforme a profundidade.
  useEffect(() => {
    const el = stage.current;
    if (!el || still || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let raf = 0, tx = 0, ty = 0, x = 0, y = 0;
    const tick = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      el.style.setProperty('--mx', x.toFixed(4));
      el.style.setProperty('--my', y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1;
      raf ||= requestAnimationFrame(tick);
    };
    el.addEventListener('pointermove', move);
    return () => { el.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, [still]);

  // Sem movimento: nada é fixado nem depende de rolagem; a página vira leitura corrida.
  const act = (kind: string, span: string, drift: string) => (still ? {} : { 'data-sc-act': kind, 'data-sc-span': span, 'data-sc-drift': drift });
  const cue = (v: string) => (still ? {} : { 'data-sc-cue': v });
  const stageProp = still ? {} : { 'data-sc-stage': '' };
  const count = (n: number) => (still ? {} : { 'data-sc-count': `0 ${n}` });
  const beat = 'O relógio do draft não espera. São cinco inimigos para ler e uma build para lembrar.';
  const champs = meta ? Object.keys(meta.champions).length : 0;
  const day = meta ? fmtDate(meta.statsDate).replace(/\.$/, '') : '';

  return (
    <div className={`lp ${still ? 'lp--still' : ''} ${gl ? 'lp--gl' : ''}`} ref={root}>
      {!still && <canvas className="lp-gl" ref={glCanvas} aria-hidden="true" />}
      <div className="lp-film" aria-hidden="true" />
      <header className="lp-bar">
        <Wordmark />
        <a className="lp-bar__link" href="#entrar">Entrar</a>
      </header>

      <main>
        {/* 1 · Abertura: cena em camadas, a câmera avança até a ponte */}
        <section className="lp-hero" data-gl="hero" {...act('pin', '2.2', '#0B0A14')}>
          <div className="lp-hero__stage" ref={stage} {...stageProp}>
            <div className="lp-scene">
              <div className="lp-plane lp-plane--sky"><Plate wide={dSky} tall={mSky} /></div>
              <div className="lp-plane lp-plane--city">
                <Plate wide={dCity} tall={mCity} />
                {!still && <Plate wide={dCity} tall={mCity} soft />}
                <div className="lp-spark" />
              </div>
              <div className="lp-mist" />
              <div className="lp-plane lp-plane--fg">
                <Plate wide={dFg} tall={mFg} />
                {!still && <Plate wide={dFg} tall={mFg} soft />}
              </div>
            </div>
            <canvas className="lp-embers" ref={embers} aria-hidden="true" />
            <div className="lp-hero__scrim" />
            <div className="lp-hero__floor" />
            <div className="lp-hero__copy">
              <p className="eyebrow" {...cue('0 0.4 0')}>Assistente de draft para Wild Rift</p>
              <h1 {...cue('0 0.42 0')} {...(still ? {} : { 'data-sc-kinetic': 'lines' })}>Escolha o campeão certo antes da partida começar.</h1>
              <p className="lp-lede" {...cue('0 0.4 0')}>Você marca os picks. O WR Draft responde com o melhor campeão, os counters e a build.</p>
              <div className="lp-cta" {...cue('0 0.38 0')}>
                <a className="btn" href="#criar-conta"><span>Criar conta</span></a>
                <a className="btn btn--ghost" href="#entrar"><span>Entrar</span></a>
              </div>
            </div>
            {!still && <p className="lp-hero__beat" data-sc-cue="0.46 0.8">{beat}</p>}
          </div>
        </section>

        {/* 2 · Como funciona: cinco passos, e o campo de partículas desenha cada um */}
        <section className="lp-how" data-gl="how" {...act('pin', '4.8', '#0B0A14')}>
          <div className="lp-how__stage" {...stageProp}>
            <span className="lp-ghost" aria-hidden="true">Draft</span>
            {!still && <div className="lp-orb" aria-hidden="true"><i /><i /><i /></div>}
            <div className="lp-how__copy">
              <p className="eyebrow lp-rule">Como funciona</p>
              {still ? (
                <>
                  <h2>Da rota<br />ao Victory.</h2>
                  <p className="lp-lede">{beat}</p>
                  <dl className="lp-ledger">
                    {HOW.map((h) => <div key={h.tick}><dt>{h.tick}</dt><dd>{h.text}</dd></div>)}
                  </dl>
                </>
              ) : (
                <>
                  <div className="lp-lines">
                    {HOW.map((h, i) => (
                      <div className="lp-step" key={h.title} data-sc-cue={h.cue}>
                        <h2>{h.title}</h2>
                        <p className="lp-lede">{h.text}</p>
                        {i === 0 && <ul className="lp-lanes">{LANES.map((l) => <li key={l.id}><LaneIcon lane={l.id} size={18} />{l.label}</li>)}</ul>}
                        {i === 1 && <ul className="lp-legend"><li data-k="ally">Aliados</li><li data-k="enemy">Inimigos</li><li data-k="ban">Bans</li></ul>}
                        {i === 3 && <ul className="lp-lanes"><li>Build</li><li>Runas</li><li>Plano de jogo</li></ul>}
                      </div>
                    ))}
                  </div>
                  <ol className="lp-ticks" aria-hidden="true">{HOW.map((h) => <li key={h.tick}>{h.tick}</li>)}</ol>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 3 · O pico: um draft de verdade, com o motor real, andando com a rolagem */}
        <section className="lp-draft" data-gl="draft" ref={draftRef} {...act('pin', '3.6', '#0E0C19')}>
          <div className="lp-draft__stage" {...stageProp}>
            <span className="lp-ghost lp-ghost--r" aria-hidden="true">Counter</span>
            <div className="lp-wrap lp-draft__grid">
              <div className="lp-draft__copy">
                <p className="eyebrow lp-rule">Veja acontecer</p>
                {still ? (
                  <>
                    <h2>Cada inimigo que entra muda a resposta.</h2>
                    <p className="lp-lede">O motor pesa counters, sinergias e a taxa de vitória do patch. No último pick, você já sabe o que escolher.</p>
                  </>
                ) : (
                  <div className="lp-lines">
                    <h2 data-sc-cue="0 0.3 0">Cada inimigo que entra muda a resposta.</h2>
                    <h2 data-sc-cue="0.26 0.62">O motor pesa counters, sinergias e a taxa de vitória do patch.</h2>
                    <h2 data-sc-cue="0.58 1">No último pick, você já sabe o que escolher.</h2>
                  </div>
                )}
                {!still && (
                  <ol className="lp-pips" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((n) => <li key={n} className={step >= n ? 'is-on' : ''} />)}
                    <li className={`lp-pips__best ${step > 5 ? 'is-on' : ''}`} />
                  </ol>
                )}
              </div>
              {meta && demo ? (
                <DraftPanel meta={meta} demo={demo} step={step} />
              ) : (
                <div className="lp-panel lp-panel--empty hx" data-gl-slot="panel"><p className="muted">A demonstração aparece assim que os dados do dia carregarem.</p></div>
              )}
            </div>
          </div>
        </section>

        {/* 4 · O que vem junto: a ficha do campeão que venceu a demonstração */}
        <section className="lp-sheet" data-gl="sheet" {...act('pan', '2.8', '#120F1D')}>
          <div className="lp-sheet__stage" {...stageProp}>
            <span className="lp-ghost" aria-hidden="true">Build</span>
            <div className="lp-rail" {...(still ? {} : { 'data-sc-pan': '0.06' })}>
              <div className="lp-rail__lead">
                {meta && demo && <div className="lp-dial lp-dial--face" aria-hidden="true"><img src={champIcon(meta, demo.winner)} alt="" /></div>}
                <p className="eyebrow lp-rule">Depois do pick</p>
                <h2>Escolheu? O resto já está na ficha.</h2>
                <p className="lp-lede">
                  {demo ? <>Esta é a de <strong>{demo.winner.name}</strong>, o pick que venceu o draft acima.</> : 'Build, runas, feitiços e ordem de habilidades do campeão escolhido.'}
                </p>
              </div>
              {meta && demo && <Sheet meta={meta} demo={demo} />}
            </div>
          </div>
        </section>

        {/* 5 · De onde vêm os números */}
        <section className="lp-facts" data-gl="facts">
          <span className="lp-ghost lp-ghost--r" aria-hidden="true">Meta</span>
          <div className="lp-wrap" data-sc-in data-sc-stagger="90">
            <p className="eyebrow lp-rule">O que alimenta as respostas</p>
            <div className="lp-facts__grid">
              {champs > 0 && <p className="lp-fact"><span className="lp-dial"><b {...count(champs)}>{champs}</b></span><span>campeões com estatística e build</span></p>}
              <p className="lp-fact"><span className="lp-dial"><b {...count(LANES.length)}>{LANES.length}</b></span><span>rotas, cada uma com o seu ranking</span></p>
              <p className="lp-fact"><span className="lp-dial"><b {...count(RANKS.length)}>{RANKS.length}</b></span><span>faixas de elo, de {RANKS[0].label} a {RANKS[RANKS.length - 1].label}</span></p>
            </div>
            <p className="lp-note">
              As taxas de vitória, pick e ban são as oficiais da Riot e da Tencent para o servidor chinês{day ? `, hoje com dados de ${day}` : ''}. As builds e os confrontos vêm do WildRiftFire. Tudo é sincronizado uma vez por dia, e depois de instalado o app abre mesmo sem internet.
            </p>
          </div>
        </section>

        {/* 6 · Fecho: os dois lados se cruzam e viram o W */}
        <section className="lp-close" data-gl="close" {...act('pin', '1.8', '#0B0A14')}>
          <div className="lp-close__stage" {...stageProp}>
            <div className="lp-mark" data-gl-slot="mark" aria-hidden="true">
              <svg className="lp-mark__hex" viewBox="0 0 512 512"><polygon points="256,40 443.1,148 443.1,364 256,472 68.9,364 68.9,148" pathLength="1" /></svg>
              <img className="lp-mark__blue" src={veeBlue} alt="" />
              <img className="lp-mark__pink" src={veePink} alt="" />
              <svg className="lp-mark__spark" viewBox="0 0 512 512"><path d="M256 186 l9 31 31 9 -31 9 -9 31 -9 -31 -31 -9 31 -9z" /></svg>
            </div>
            <div className="lp-close__copy">
              <h2>Seu próximo draft começa aqui.</h2>
              <p className="lp-lede">Crie sua conta em menos de um minuto, com e-mail ou com o Google.</p>
              <div className="lp-cta" {...cue('0.3')} {...(still ? {} : { 'data-sc-rise': '0' })}>
                <a className="btn" href="#criar-conta"><span>Criar conta</span></a>
                <a className="btn btn--ghost" href="#entrar"><span>Já tenho conta</span></a>
              </div>
            </div>
            <footer className="lp-foot">
              <p>Projeto de fã, sem vínculo com a Riot Games. Wild Rift e League of Legends são marcas da Riot Games, Inc. · <a href="./privacidade.html" target="_blank" rel="noopener">Privacidade</a></p>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}
