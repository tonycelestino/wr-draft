// Extrai builds, counters e sinergias de uma página de guia do WildRiftFire.
import * as cheerio from 'cheerio';

export const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const LANE = { solo: 'top', baron: 'top', jungle: 'jungle', mid: 'mid', duo: 'adc', adc: 'adc', dragon: 'adc', support: 'support' };
const laneFromSrc = (src = '') => LANE[/white-([a-z]+)\.png/.exec(src)?.[1]] ?? null;
const slugFromSrc = (src = '') => /\/([a-z0-9-]+)\.(?:png|webp|jpg)/i.exec(src)?.[1] ?? null;
const abs = (src) => (src.startsWith('http') ? src : `https://www.wildriftfire.com${src}`);

export function parseGuide(html) {
  const $ = cheerio.load(html);
  const assets = { items: {}, runes: {}, spells: {} };

  // Registra o ícone e devolve o slug usado como id
  const reg = (kind, holder, extra = {}) => {
    const $h = $(holder);
    const img = $h.find('img').first();
    const src = img.attr('src') ?? img.attr('data-src');
    const slug = slugFromSrc(src);
    if (!slug) return null;
    const name = ($h.find('.name').first().text() || img.attr('alt') || slug).trim();
    assets[kind][slug] = { name, src: abs(src), ...extra };
    return slug;
  };
  const list = (kind, scope) => scope.find('.ico-holder').toArray().map((h) => reg(kind, h)).filter(Boolean);

  // Guias disponíveis (um por rota); páginas de rota única não têm seletor
  const guides = $('.wf-champion__guide-selector [data-guide-id]')
    .toArray()
    .map((el) => ({
      gid: $(el).attr('data-guide-id'),
      lane: laneFromSrc($(el).find('img').attr('src')),
      tier: $(el).find('.rank').text().trim() || null,
    }));
  if (!guides.length) {
    const gid = $('.wf-champion__data__items[data-guide-id]').first().attr('data-guide-id');
    const info = $('.additional-info');
    guides.push({
      gid,
      lane: laneFromSrc(info.find('img[src*="/lanes/"]').attr('src')) ?? laneFromSrc($('.champion img.lane').attr('src')),
      tier: info.find('.rank').first().text().trim() || null,
    });
  }

  const builds = [];
  for (const g of guides) {
    if (!g.gid || !g.lane) continue;
    const block = (cls) => $(`.${cls}[data-guide-id="${g.gid}"]`).first();
    const items = block('wf-champion__data__items');
    const spellsBlock = block('wf-champion__data__spells');
    const sit = block('wf-champion__data__situational');
    // O bloco de skills não tem data-guide-id em páginas de guia único
    let skills = block('wf-champion__data__skills');
    if (!skills.length) skills = $('.wf-champion__data__skills').first();

    const section = (name) => list('items', items.find(`.section.${name}`));
    const runes = spellsBlock
      .find('.section.runes .ico-holder')
      .toArray()
      .map((h) => {
        const cls = ($(h).find('img').attr('class') ?? '').trim();
        return reg('runes', h, cls === 'keystone' ? { keystone: true } : cls ? { tree: cls } : {});
      })
      .filter(Boolean);

    const rows = skills.find('.skills-mod__abilities__row ul[data-row]').toArray();
    const abilities = rows.map((ul) => $(ul).closest('.skills-mod__abilities__row').children('span').first().text().trim());
    const order = Array(15).fill(0);
    rows.forEach((ul, i) => {
      $(ul).find('li.lit').each((_, li) => {
        const lvl = +$(li).attr('level');
        if (lvl >= 1 && lvl <= 15) order[lvl - 1] = i + 1;
      });
    });
    const priority = skills
      .find('.skills-mod__quick:not(.mobile) .skills-mod__quick__order img')
      .toArray()
      .map((img) => abilities.indexOf($(img).attr('alt')) + 1)
      .filter((n) => n > 0);

    // Counters e sinergias vêm por guia (rota), cada um com a rota em que o outro campeão joga.
    // Em páginas de guia único o bloco não tem data-guide-id.
    let duel = $(`.skills-counters-block[data-guide-id="${g.gid}"]`).first();
    if (!duel.length) duel = guides.length === 1 ? $('body') : $();
    const links = (kind) =>
      duel
        .find(`.counters-mod.${kind} .ico-holder`)
        .toArray()
        .map((h) => ({
          slug: /\/guide\/([a-z0-9-]+)/.exec($(h).find('a.champion').attr('href') ?? '')?.[1],
          lane: laneFromSrc($(h).find('img.lane').attr('src')),
        }))
        .filter((l) => l.slug);

    const build = {
      lane: g.lane,
      tier: g.tier,
      tags: block('wf-champion__about__tags').find('.wf-champion__about__tags__tag').toArray().map((t) => $(t).text().trim()),
      start: section('starting'),
      core: section('core'),
      boots: section('boots'),
      final: section('final'),
      situational: sit
        .find('.section.situation')
        .toArray()
        .map((s) => ({ label: $(s).find('span.situation').first().text().trim(), items: list('items', $(s)) }))
        .filter((s) => s.items.length),
      spells: list('spells', spellsBlock.find('.section.spells')),
      runes,
      abilities,
      skillOrder: order.every((n) => n > 0) ? order : [],
      skillPriority: priority,
      counters: links('counters'),
      synergies: links('synergies'),
    };
    if (build.core.length && build.runes.length) builds.push(build);
  }

  const champs = (sel) =>
    $(sel)
      .find('a.champion')
      .toArray()
      .map((a) => /\/guide\/([a-z0-9-]+)/.exec($(a).attr('href') ?? '')?.[1])
      .filter(Boolean);

  return {
    patch: $('.additional-info .title').filter((_, el) => $(el).text().trim() === 'Patch').next('.data').text().trim() || null,
    builds,
    counters: champs('.counters-mod.counters'),
    synergies: champs('.counters-mod.synergies'),
    assets,
  };
}
