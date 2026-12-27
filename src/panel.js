// The list beside the Earth: search, filters, reports and countries.
import { KINDS } from './kinds.js';
import { plain, shortDate, monthName } from './geo.js';
import { countryName, campaignName } from './card.js';

const $ = (id) => document.getElementById(id), PAGE = 60;
const make = (tag, text, name) => { const e = document.createElement(tag); if (text) e.textContent = text; if (name) e.className = name; return e; };

export function createPanel(app) {
  const { filter } = app;
  let room = PAGE, tab = 'reports', wait = 0;

  // Each choice shows how many reports it would give with the other filters on.
  function choices(select, key, any, name, value) {
    const tally = new Map();
    for (const i of app.counting(key)) { const v = app.reports[i][key] ?? value; tally.set(v, (tally.get(v) ?? 0) + 1); }
    if (filter[key] && !tally.has(filter[key])) tally.set(filter[key], 0);
    const list = [...tally].filter(([v]) => v).sort((a, b) => (a[0] === value) - (b[0] === value) || name(a[0]).localeCompare(name(b[0])));
    select.replaceChildren(new Option(any, ''), ...list.map(([v, n]) => new Option(`${name(v)} (${n.toLocaleString('en')})`, v)));
    select.value = filter[key] ?? '';
  }
  function row(i) {
    const r = app.reports[i], li = make('li'), b = make('button');
    b.style.setProperty('--kind', r.review ? '#9aa6bd' : KINDS[r.kind].color);
    b.dataset.report = i;
    b.append(make('b', r.who), make('i'), make('span', `${KINDS[r.kind].name}, ${shortDate(r)}`));
    if (!app.area) b.append(make('small', r.place));
    if (r.review) b.append(make('em', 'Needs review'));
    b.onclick = () => { app.stop(); app.select(i); };
    li.append(b);
    return li;
  }
  function showReports() {
    const list = app.list;
    $('items').replaceChildren(...list.slice(0, room).map(row));
    if (list.length > room) {
      const li = make('li'), b = make('button', `Show ${Math.min(PAGE, list.length - room)} more`, 'wide');
      b.onclick = () => { const from = room; room += PAGE; showReports(); $('items').children[from]?.firstChild.focus(); };
      li.append(b);
      $('items').append(li);
    }
    if (!list.length) $('items').append(make('li', app.area ? 'No reports here with these choices. Try another month, or press All year.' : 'Nothing matches. Try fewer filters or another spelling.', 'none'));
  }
  function showCountries() {
    const tally = new Map();
    for (const i of app.counting('country')) { const c = app.reports[i].country; if (!tally.has(c)) tally.set(c, []); tally.get(c).push(i); }
    const list = [...tally].sort((a, b) => b[1].length - a[1].length), most = list[0]?.[1].length ?? 1;
    $('items').replaceChildren(...list.map(([code, members]) => {
      const li = make('li'), b = make('button', '', 'country'), bar = make('i');
      bar.style.width = `${Math.max(1, (members.length / most) * 100)}%`;
      b.append(make('b', countryName(code)), make('span', members.length.toLocaleString('en')), bar);
      b.setAttribute('aria-pressed', filter.country === code);
      b.onclick = () => { app.stop(); tab = 'reports'; filter.country = null; app.refresh(); app.openCountry(code); };
      li.append(b);
      return li;
    }));
  }
  function chips() {
    const list = [];
    const chip = (text, off) => { const b = make('button', text, 'chip'); b.append(make('span', '×')); b.setAttribute('aria-label', `Remove: ${text}`); b.onclick = off; list.push(b); };
    if (filter.group) chip(`Linked to ${campaignName(filter.group)}`, () => { filter.group = null; app.refresh(); });
    if (!app.area && (filter.words || filter.country || filter.sector || filter.address || filter.month !== null)) chip('Clear filters', () => { app.clear(); $('search').value = ''; app.refresh(); });
    $('chips').replaceChildren(...list);
  }
  const panel = {
    show() {
      $('list').classList.toggle('area', Boolean(app.area));
      document.body.classList.toggle('listing', !$('list').hidden);
      $('back').hidden = $('note').hidden = !app.area;
      $('list').querySelector('h2').textContent = app.area ? app.area.name : 'Search and filters';
      if ($('list').hidden) return; // nothing to draw until it is open
      room = PAGE;
      choices($('country'), 'country', 'Every country', countryName);
      choices($('sector'), 'sector', 'Every sector', (v) => v, 'Not given');
      $('month').value = filter.month ?? '';
      $('kind-pick').value = filter.kinds.size === 1 ? [...filter.kinds][0] : '';
      $('evidence').value = filter.strong ? 'strong' : '';
      $('address').checked = filter.address;
      $('review').checked = filter.review;
      chips();
      for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.tab === tab);
      const n = app.list.length, waiting = app.list.filter((i) => app.reports[i].review).length;
      $('found').textContent = tab === 'countries' ? 'Number of reports, not how dangerous a country is. Some countries publish more.'
        : `${n.toLocaleString('en')} ${n === 1 ? 'report' : 'reports'}${waiting ? `, ${waiting.toLocaleString('en')} need review` : ''}${filter.month !== null ? ` in ${monthName(filter.month)}` : ''}`;
      tab === 'countries' ? showCountries() : showReports();
      $('items').scrollTop = 0;
      panel.current();
    },
    // Mark the report whose card is open.
    current() { for (const b of $('items').querySelectorAll('[data-report]')) b.setAttribute('aria-current', Number(b.dataset.report) === app.selected);
      $('items').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    },
    open() { $('list').hidden = false; $('help').hidden = true; if (app.area) tab = 'reports'; panel.show(); },
    close() { if ($('list').hidden) return; $('list').hidden = true; if (app.area) app.goHome(); $('list').hidden = true; panel.show(); },
    toggle() { $('list').hidden ? panel.open() : panel.close(); },
    search(text) { $('search').value = text; read(); }
  };
  function read() { const w = plain($('search').value).split(/\s+/).filter(Boolean); filter.words = w.length ? w : null; app.refresh(); }
  $('search').oninput = () => { clearTimeout(wait); wait = setTimeout(() => { app.stop(); tab = 'reports'; read(); }, 180); };
  $('back').onclick = () => app.goHome();
  const change = (id, set) => { $(id).onchange = (e) => { app.stop(); set(e.target); app.refresh(); }; };
  $('country').onchange = (e) => { app.stop(); if (e.target.value) app.openCountry(e.target.value); };
  change('sector', (e) => { filter.sector = e.value || null; });
  change('month', (e) => { filter.month = e.value === '' ? null : Number(e.value); });
  change('kind-pick', (e) => { filter.kinds = new Set(e.value ? [e.value] : Object.keys(KINDS)); });
  change('evidence', (e) => { filter.strong = e.value === 'strong'; });
  change('address', (e) => { filter.address = e.checked; });
  $('review').onchange = async (e) => {
    app.stop();
    e.target.disabled = true;
    try { await app.review(e.target.checked); } catch { e.target.checked = false; $('found').textContent = 'The review list did not load. Check your connection and try again.'; }
    e.target.disabled = false;
  };
  for (const [id, k] of Object.entries(KINDS)) $('kind-pick').append(new Option(k.name, id));
  for (const b of $('tabs').children) b.onclick = () => { tab = b.dataset.tab; panel.show(); };
  return panel;
}
