import { useRef } from 'react';
import { IconClose } from '../components/Icons';
import { useDialog } from './keys';
import { Key } from './parts';

/** Cada linha: as teclas (alternativas separadas) e o que fazem. */
const GROUPS: { title: string; rows: [string[], string][] }[] = [
  {
    title: 'Registrar o draft',
    rows: [
      [['B', 'A', 'I', 'P'], 'Marca ban, aliado, inimigo ou seu pick e já abre a busca'],
      [['Enter'], 'Coloca o campeão marcado; a busca continua pronta para o próximo'],
      [['Espaço'], 'Com a busca vazia, troca o destino'],
      [['←', '↑', '↓', '→'], 'Escolhe outro resultado da busca'],
      [['Backspace'], 'Com a busca vazia, desfaz a última mudança (Ctrl+Z também)'],
      [['Shift + 1…9'], 'Escolhe a sugestão com esse número; com o destino em Ban, marca como banida'],
      [['Shift + Enter'], 'Abre a ficha do campeão marcado'],
      [['Esc'], 'Limpa a busca e depois sai dela'],
    ],
  },
  {
    title: 'No draft, fora da busca',
    rows: [
      [['/', 'Espaço'], 'Abre a busca'],
      [['G'], 'Gera a estratégia do seu pick'],
      [['N'], 'Novo draft (dá para desfazer)'],
      [['P'], 'Com o pick confirmado, troca o pick'],
    ],
  },
  {
    title: 'Em qualquer sala',
    rows: [
      [['1', '2', '3', '4'], 'Comando, Draft, Meta e Partidas'],
      [['R'], 'Próxima rota (Shift volta)'],
      [['E'], 'Próximo elo (Shift volta)'],
      [['?'], 'Esta lista'],
    ],
  },
  {
    title: 'Comando e Meta',
    rows: [
      [['N'], 'No Comando, começa um draft na rota marcada'],
      [['↑', '↓'], 'No Meta, anda pela tabela; Enter abre a ficha'],
      [['V'], 'No Meta, alterna entre rota e panorama'],
      [['F'], 'No Meta, destaca seus favoritos'],
    ],
  },
  {
    title: 'Ficha e plano de jogo',
    rows: [
      [['↑', '↓', 'Espaço'], 'Rola a leitura'],
      [['R', 'E'], 'Na ficha, troca a rota e o elo'],
      [['Esc'], 'Fecha'],
    ],
  },
];

/** A cola dos atalhos. */
export function Shortcuts({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useDialog(box, body, onClose);
  return (
    <div className="dk-veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dk-panel dk-keys" role="dialog" aria-modal="true" aria-labelledby="dk-keys-title" tabIndex={-1} ref={box}>
        <header>
          <h2 id="dk-keys-title">Atalhos do teclado</h2>
          <p className="muted">Para registrar o draft com uma mão enquanto a outra segura o celular ou o tablet.</p>
          <button className="icon" onClick={onClose} aria-label="Fechar"><IconClose /></button>
        </header>
        <div className="dk-keys__body" ref={body}>
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3>{g.title}</h3>
              <dl>
                {g.rows.map(([keys, what]) => (
                  <div key={what}>
                    <dt>{keys.map((k) => <Key key={k}>{k}</Key>)}</dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
