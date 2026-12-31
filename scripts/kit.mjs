// Características do kit de um campeão, lidas dos textos das habilidades no Data Dragon.
// É uma leitura por palavra-chave do kit de PC: indica quem tem cura, escudo e controle, não mede quanto.

const text = (html) => (html ?? '').replace(/<[^>]+>/g, ' ');

const HEAL = /\bheal(s|ing|ed)?\b|restor(e|es|ing)\b[^.]{0,40}\bhealth\b|regenerat\w+[^.]{0,30}\bhealth\b/i;
const SHIELD = /\bshield(s|ing|ed)?\b/i;
const CONTROL =
  /\bstun(s|ned|ning)?\b|\broot(s|ed|ing)?\b|knock(s|ed|ing)?\s?(up|back|aside|away|them|enemies)|airborne|suppress|taunt|\bfear(s|ed)?\b|\bflee\b|charm|sleep|drows|polymorph|\bpull(s|ed|ing)?\b|silenc|\bsnare|immobiliz|petrif|berserk/i;

/**
 * Quantas habilidades do campeão (passiva + 4) falam de cura, escudo e controle de grupo.
 * @param {{ passive?: { description?: string }, spells?: { description?: string, tooltip?: string }[] } | undefined} champ entrada do championFull.json
 * @returns {[number, number, number] | null} [cura, escudo, controle], cada um de 0 a 5; null sem dados
 */
export function kitTraits(champ) {
  if (!champ?.spells?.length) return null;
  const parts = [text(champ.passive?.description), ...champ.spells.map((s) => `${text(s.description)} ${text(s.tooltip)}`)];
  const count = (re) => parts.filter((p) => re.test(p)).length;
  return [count(HEAL), count(SHIELD), count(CONTROL)];
}
