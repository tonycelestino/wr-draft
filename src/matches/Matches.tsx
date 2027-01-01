import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { laneLabel } from '../data';
import { Icon } from '../icons/Icon';
import type { Meta, Rank } from '../types';
import { Import } from './Import';
import { MatchPage } from './MatchPage';
import type { PlayedDraft } from './plan';
import { linkMatch } from './usePlan';
import { dec, Face, num, RESULT_PT, when } from './parts';
import { extremes, MIN_GAMES, retrospect, type ChampLine } from './stats';
import { useMatches } from './useMatches';
import { accuracy } from '../forecast';
import { useForecasts } from '../useForecasts';

interface Props {
  meta: Meta;
  rank: Rank;
  uid: string | null;
  /** O draft de onde veio o pedido de importar: a importação abre sozinha e a partida fica ligada a ele. */
  played?: PlayedDraft | null;
  /** A importação pedida pelo draft terminou ou foi fechada. */
  onPlayed?: () => void;
  /** No painel de tela grande, as folhas viram janelas sobre um véu e a página de uma partida ocupa a sala. */
  veil?: boolean;
  /** Avisa quando uma janela (importar, escolher campeão) abre ou fecha. */
  onOverlay?: (open: boolean) => void;
}

function Tile({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div className={`mt-tile ${tone ? `mt-tile--${tone}` : ''}`}>
      <span className="mt-tile__label">{label}</span>
      <strong>{value}</strong>
      {note && <span className="mt-tile__note">{note}</span>}
    </div>
  );
}

function ChampRow({ meta, line }: { meta: Meta; line: ChampLine }) {
  const rate = line.winRate ?? 0;
  return (
    <li className="mt-champ">
      <Face meta={meta} id={line.champion} size={40} />
      <div className="mt-champ__main">
        <span className="mt-champ__name">{meta.champions[line.champion]?.name ?? line.champion}</span>
        <span className="mt-bar" aria-hidden="true"><i style={{ width: `${rate}%` }} /></span>
      </div>
      <span className="mt-champ__num"><b>{Math.round(rate)}%</b><small>{line.wins}V {line.games - line.wins}D</small></span>
      <span className="mt-champ__num"><b>{dec(line.kda, 2)}</b><small>KDA</small></span>
    </li>
  );
}

/** A Central de Partidas: o retrospecto do jogador, o arquivo do que ele importou e, ao abrir uma partida, a página dela. */
export function Matches({ meta, rank, uid, played = null, onPlayed, veil = false, onOverlay }: Props) {
  const store = useMatches(uid, meta);
  const [importing, setImporting] = useState(!!played);
  const [open, setOpen] = useState<{ id: string; fresh: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const [picking, setPicking] = useState(false);
  // Onde a lista estava rolada quando a partida abriu, para voltar ao mesmo ponto
  const scrolled = useRef(0);
  const retro = useMemo(() => retrospect(store.matches), [store.matches]);
  const forecasts = useForecasts(uid);
  const hits = useMemo(() => accuracy(store.matches, forecasts), [store.matches, forecasts]);
  const ends = useMemo(() => extremes(retro), [retro]);
  const shown = store.matches.find((m) => m.id === open?.id) ?? null;
  const name = (id: string) => meta.champions[id]?.name ?? id;
  const busy = importing || picking;
  // Antes de a janela aparecer na tela: senão, um atalho apertado nesse intervalo troca de sala e fecha a janela
  useLayoutEffect(() => {
    onOverlay?.(busy);
    return () => onOverlay?.(false);
  }, [busy, onOverlay]);
  // No painel, a janela é desenhada sobre a tela inteira, fora da sala: dentro dela ficaria presa à área que rola
  const wrap = useCallback(
    (node: ReactNode) => (veil ? createPortal(<div className="dk-veil">{node}</div>, document.querySelector('.desk') ?? document.body) : node),
    [veil],
  );
  // O que rola é a sala, no painel, e a página inteira, no celular
  const scroller = () => (veil ? document.querySelector<HTMLElement>('.dk-main') : null);
  const openMatch = (id: string, fresh: boolean) => {
    scrolled.current = scroller()?.scrollTop ?? window.scrollY;
    setOpen({ id, fresh });
  };
  const back = useCallback(() => setOpen(null), []);
  const on = shown?.id ?? null;
  useLayoutEffect(() => {
    const box = veil ? document.querySelector<HTMLElement>('.dk-main') : null;
    const top = on ? 0 : scrolled.current;
    if (box) box.scrollTop = top;
    else window.scrollTo(0, top);
  }, [on, veil]);
  const games = retro.all.games;
  const champs = all ? retro.champions : retro.champions.slice(0, 5);

  if (shown) {
    return <MatchPage key={shown.id} meta={meta} rank={rank} match={shown} uid={uid} store={store} auto={!!open?.fresh} wide={veil} wrap={wrap} onOverlay={setPicking} onBack={back} />;
  }

  return (
    <div className="mt">
      <section className="block mt-head">
        <div>
          <p className="eyebrow">Central de Partidas</p>
          <h1 className="mt-title">Suas partidas</h1>
          <p className="muted mt-lead">
            Tire prints das telas do Wild Rift ao fim da partida. O app lê os números, guarda no seu arquivo e aponta o que mudar no próximo jogo.
          </p>
        </div>
        <button className="paint mt-import" onClick={() => setImporting(true)} disabled={!uid}>Importar prints</button>
      </section>

      {store.status === 'offline' && (
        <p className="notice">Não deu para buscar o seu arquivo agora. <button className="link" onClick={store.retry}>Tentar de novo</button></p>
      )}

      {store.status === 'loading' ? (
        <p className="muted empty">Abrindo o arquivo…</p>
      ) : !store.matches.length ? (
        <section className="block mt-empty">
          <h2>Como funciona</h2>
          <ol className="mt-steps">
            <li><b>Uma partida a fundo.</b> No fim do jogo, tire print do placar e, em Stats, das telas Data (General), Item e Graph (Gold). Você recebe uma análise da partida.</li>
            <li><b>O histórico de uma vez.</b> Tire prints da lista do seu histórico de partidas. Cada print traz várias partidas e alimenta o retrospecto.</li>
            <li><b>O app guarda só os números.</b> Os prints são lidos e descartados, e apelidos de jogadores nunca são guardados.</li>
          </ol>
        </section>
      ) : (
        <div className="mt-cols">
          <section className="block mt-retro">
            <div className="block__head">
              <h2><Icon name="taxa-vitoria" size={18} /> Seu retrospecto</h2>
              <span className="muted">{games} {games === 1 ? 'partida' : 'partidas'}{retro.remakes ? ` · ${retro.remakes} refeita${retro.remakes > 1 ? 's' : ''}` : ''}</span>
            </div>
            {games ? (
              <>
                <div className="mt-tiles">
                  <Tile label="Vitórias" value={`${Math.round(retro.all.winRate ?? 0)}%`} note={`${retro.all.wins}V ${games - retro.all.wins}D`} tone={(retro.all.winRate ?? 0) >= 50 ? 'good' : 'bad'} />
                  <Tile label="KDA" value={dec(retro.all.kda, 2)} note={`${dec(retro.all.kills)} / ${dec(retro.all.deaths)} / ${dec(retro.all.assists)}`} />
                  <Tile label="Ouro médio" value={num(retro.all.gold)} note={retro.mvp + retro.svp ? `${retro.mvp} MVP · ${retro.svp} SVP` : undefined} />
                  {retro.streak && retro.streak.count > 1 ? (
                    <Tile label="Sequência" value={retro.streak.count} note={retro.streak.result === 'win' ? 'vitórias seguidas' : 'derrotas seguidas'} tone={retro.streak.result === 'win' ? 'good' : 'bad'} />
                  ) : retro.recent ? (
                    <Tile label="Últimas 10" value={`${Math.round(retro.recent.winRate ?? 0)}%`} note={`KDA ${dec(retro.recent.kda, 2)}`} tone={(retro.recent.winRate ?? 0) >= 50 ? 'good' : 'bad'} />
                  ) : null}
                </div>
                {retro.recent && retro.streak && retro.streak.count > 1 && (
                  <p className="mt-note">Nas últimas 10: {Math.round(retro.recent.winRate ?? 0)}% de vitórias, KDA {dec(retro.recent.kda, 2)}.</p>
                )}
                {games < 10 && <p className="mt-note muted">Com poucas partidas, cada jogo muda muito estes números.</p>}

                {!!hits.linked && (
                  <p className="mt-note">
                    {hits.called ? <>Previsão do draft: o favorito da barra venceu em <b>{hits.hit} de {hits.called}</b></> : 'Previsão do draft: ainda sem partida com favorito'}
                    {hits.even ? ` · ${hits.even} ${hits.even === 1 ? 'draft equilibrado' : 'drafts equilibrados'}, sem favorito` : ''}.
                    {hits.called > 0 && hits.called < 30 && <span className="muted"> Ainda é pouca partida para medir o acerto.</span>}
                  </p>
                )}

                {!!retro.champions.length && (
                  <>
                    <h3 className="mt-sub">Por campeão</h3>
                    <ul className="mt-champs">{champs.map((c) => <ChampRow key={c.champion} meta={meta} line={c} />)}</ul>
                    {retro.champions.length > 5 && (
                      <button className="link" onClick={() => setAll(!all)}>{all ? 'Mostrar só os 5 mais jogados' : `Ver os ${retro.champions.length} campeões`}</button>
                    )}
                    {ends && (
                      <p className="mt-note">
                        Com {MIN_GAMES} partidas ou mais: seu melhor aproveitamento é com <b>{name(ends.best.champion)}</b> ({Math.round(ends.best.winRate ?? 0)}% em {ends.best.games}) e o pior com{' '}
                        <b>{name(ends.worst.champion)}</b> ({Math.round(ends.worst.winRate ?? 0)}% em {ends.worst.games}).
                      </p>
                    )}
                  </>
                )}
                {!!retro.unknown && <p className="mt-note muted">{retro.unknown} {retro.unknown === 1 ? 'partida está' : 'partidas estão'} sem campeão reconhecido e fica{retro.unknown === 1 ? '' : 'm'} fora da lista por campeão. Abra a partida para escolher.</p>}
              </>
            ) : (
              <p className="muted">Só partidas refeitas até aqui.</p>
            )}
          </section>

          <section className="block mt-archive">
            <div className="block__head">
              <h2><Icon name="tempo" size={18} /> Arquivo</h2>
              <span className="muted">mais recentes primeiro</span>
            </div>
            <ul className="mt-list">
              {store.matches.map((m) => (
                <li key={m.id}>
                  <button className={`mt-row mt-row--${m.result}`} onClick={() => openMatch(m.id, false)}>
                    <Face meta={meta} id={m.champion} />
                    <span className="mt-row__main">
                      <span className="mt-row__name">{m.champion ? name(m.champion) : 'Campeão não reconhecido'}</span>
                      <span className="mt-row__meta">{m.lane ? `${laneLabel(m.lane)} · ` : ''}{when(m)}</span>
                    </span>
                    <span className="mt-row__kda"><b>{m.kills}/{m.deaths}/{m.assists}</b><small>{num(m.gold)} de ouro</small></span>
                    <span className="mt-row__end">
                      <b>{RESULT_PT[m.result]}</b>
                      <small>
                        {m.badge && <i className="mt-tag mt-tag--badge">{m.badge.toUpperCase()}</i>}
                        {m.analysis ? <i className="mt-tag mt-tag--on">análise</i> : m.source === 'detail' ? <i className="mt-tag">detalhe</i> : null}
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {importing && wrap(
        <Import
          meta={meta} rank={rank} store={store} played={played}
          onClose={() => { setImporting(false); onPlayed?.(); }}
          onSaved={(id, champion) => {
            if (uid && id && played && champion === played.pick) linkMatch(uid, id, played);
            setImporting(false);
            onPlayed?.();
            if (id) openMatch(id, true);
          }}
        />,
      )}

    </div>
  );
}
