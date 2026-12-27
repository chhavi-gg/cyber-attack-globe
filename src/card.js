// Fills the card for one report. Everything here repeats what the source says, and says so when something is unknown.
import { KINDS } from './kinds.js';
import { showDate } from './geo.js';

const $ = (id) => document.getElementById(id);
const names = new Intl.DisplayNames('en', { type: 'region' });
export const countryName = (code) => (code ? names.of(code) : 'Country not given');
const CAMPAIGNS = { 'bank-of-maharashtra-mahapay-dec-2026': 'Bank of Maharashtra and MahaPay', litellm: 'LiteLLM' };
export const campaignName = (id) => CAMPAIGNS[id] ?? id[0].toUpperCase() + id.slice(1);

export const DATES = {
  tracker_month: 'The month a tracker lists', tracker_start: 'The start date a tracker lists', report_date: 'The day it was reported', reported: 'The day it was reported', disclosure: 'The day it was made public',
  incident_date: 'The day it happened', incident: 'The day it happened', incident_start: 'The day it began', discovered: 'The day it was discovered', regulator_breach_date: 'The breach date given to the regulator', existing_project: 'The day it happened or was made public'
};
export const SPOTS = {
  reported_country_centroid: 'The source gives only the country, not a city.',
  tracker_reported_location: 'A tracker lists this city or area. It is approximate.',
  original_project_location: 'This is the organisation\'s city, or the main place affected.',
  reporting_jurisdiction: 'This is where it was reported to a regulator. The organisation\'s own location is not verified.',
  organization_address_city: 'This is the organisation\'s address. The attack may have happened elsewhere.'
};
export const TIERS = {
  primary_or_company_disclosure_link: 'The company or a regulator published a notice',
  comparitech_higher_grade_source_ledger: 'Comparitech lists sources for it and gave it a higher evidence grade',
  tracker_or_existing_reference: 'Listed by a tracker or a news source',
  index_only_needs_specific_source: 'Only a general list mentions it. A specific source is still needed',
  disputed_or_date_uncertain: 'Disputed, or the date is uncertain',
  link_not_found_needs_replacement: 'The source page is gone and needs replacing'
};
export const CHECKS = {
  reachable: 'The link opened when it was checked', incident_link_in_retrieved_observation: 'The link comes from Comparitech\'s record and was not opened separately',
  access_or_transport_error: 'The checker could not open the link. It may still open for you', web_source_retrieved: 'The page was opened', web_source_retrieved_replacement: 'A replacement page was found and opened',
  notice_pdf_retrieved: 'The notice was downloaded', regulator_detail_and_notice_retrieved: 'The regulator\'s page and the notice were opened', not_found: 'The page was not found'
};
const STATUS = { claimed: 'claimed, not confirmed', potential: 'possible, not confirmed', approximate: 'approximate', estimated: 'estimated', state_partial: 'in one state only', confirmed: 'confirmed by the source' };
const words = (s) => s.replaceAll('_', ' ');

export function impactText(impact) {
  if (!impact) return '';
  const number = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('en') : String(n));
  const range = !impact.n ? `Up to ${number(impact.to)}` : impact.to && Number(impact.to) !== Number(impact.n) ? `${number(impact.n)} to ${number(impact.to)}` : `${impact.status === 'minimum' ? 'At least ' : ''}${number(impact.n)}`;
  return `${range} ${words(impact.unit ?? 'affected')}${STATUS[impact.status] ? ` (${STATUS[impact.status]})` : ''}`;
}
// Only ordinary web links are ever put on the page.
export const safe = (url) => { try { return /^https?:$/.test(new URL(url).protocol); } catch { return false; } };
function link(url, text) {
  const a = document.createElement('a');
  Object.assign(a, { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text });
  return a;
}
function fact(name, ...value) {
  const dt = document.createElement('dt'), dd = document.createElement('dd');
  dt.textContent = name;
  dd.append(...value);
  return [dt, dd];
}
function action(text, run) { const b = document.createElement('button'); b.textContent = text; b.onclick = run; return b; }

export function fillCard(r, d, tools) {
  $('card').style.setProperty('--kind', KINDS[r.kind].color);
  $('card').style.setProperty('--deep', KINDS[r.kind].deep);
  $('kind').textContent = KINDS[r.kind].name;
  $('who').textContent = r.who;
  $('review-note').hidden = !r.review;
  $('company').replaceChildren(...fact('Place', r.place), ...fact(d ? (/tracker/.test(d.basis) ? 'Listed for' : /discover/.test(d.basis) ? 'Discovered' : /incident|start|breach_date/.test(d.basis) ? 'Date' : 'Reported') : 'Date', showDate(r)), ...(r.sector ? fact('Sector', r.sector) : []));
  $('what').textContent = d ? d.what : 'Loading the details';
  $('blamed').textContent = d ? d.blamed || 'The source names no one.' : '';
  $('impact').textContent = d?.impact ? `Affected: ${impactText(d.impact)}.` : '';
  $('more').hidden = !d;
  $('source').hidden = !d;
  const extra = [];
  const same = tools.sameName(r), group = r.group ? tools.sameGroup(r) : 0;
  if (same > 1) extra.push(action(`See all ${same} reports with this name`, () => tools.showName(r)));
  if (group > 1) extra.push(action(`${group} reports are linked to ${campaignName(r.group)}. See them`, () => tools.showGroup(r)));
  $('related').replaceChildren(...extra);
  if (!d) return;

  $('source').hidden = !safe(d.url);
  if (safe(d.url)) $('source').href = d.url;
  $('source').textContent = d.index ? `Open the list it came from: ${d.source}` : `Read the source: ${d.source}`;
  const facts = [...fact('Date', DATES[d.basis] ?? words(d.basis ?? 'Not explained'))];
  facts.push(...fact('Place', SPOTS[r.spot]));
  if (d.sector) facts.push(...fact('Sector', d.sector.replace(/(^|; )[A-U] - /g, '$1')));
  if (d.address) {
    const where = `${d.address.city ? `${d.address.city}, ` : ''}${countryName(d.address.country)} (${words(d.address.type).replace(' lei', ', company register').replace(' 2026 filing', ', 2026 filing')}) `;
    facts.push(...fact('Address', where, ...(safe(d.address.url) ? [link(d.address.url, 'where this comes from')] : [])));
  }
  if (d.reportedTo) facts.push(...fact('Reported in', `${d.reportedTo}${d.reportedOn ? `, ${d.reportedOn}` : ''}`));
  facts.push(...fact('Evidence', TIERS[d.tier] ?? words(d.tier)));
  if (d.confirmation || d.grade) facts.push(...fact('Comparitech', [d.confirmation && words(d.confirmation), d.grade && `grade ${d.grade}`].filter(Boolean).join(', ')));
  facts.push(...fact('Link check', CHECKS[d.check] ?? words(d.check)));
  if (d.note) facts.push(...fact('Note', d.note));
  $('facts').replaceChildren(...facts);

  const links = (d.links ?? []).filter((s) => safe(s.url));
  $('others').hidden = !links.length;
  $('others-title').textContent = `${links.length} more ${links.length === 1 ? 'source' : 'sources'}`;
  $('others-list').replaceChildren(...links.map((s) => { const li = document.createElement('li'); li.append(link(s.url, s.name || new URL(s.url).hostname)); if (s.note) li.append(`, ${s.note}`); return li; }));
}

// The four cards of a report. Next turns to the following card, and after the last one to the next report.
export function createDeck({ calm, after, before, turned }) {
  const pages = [...document.querySelectorAll('#body .page')], sheet = $('sheet');
  let at = 0;
  function show(page, move = true, back = false) {
    at = page;
    const put = () => {
      pages.forEach((p, i) => { p.hidden = i !== at; });
      $('body').scrollTop = 0;
      $('turn').textContent = `Card ${at + 1} of ${pages.length}`;
      $('previous').hidden = at === 0;
      $('next').textContent = at === pages.length - 1 ? 'Next report' : 'Next';
      $('card').dataset.left = pages.length - 1 - at;
    };
    if (!move || calm) return put();
    const away = { transform: `translateX(${back ? -46 : 46}px) rotate(${back ? -5 : 5}deg)`, opacity: 0 };
    sheet.animate([{ transform: 'none', opacity: 1 }, away], { duration: 150, easing: 'ease-in' }).finished.then(() => {
      put();
      sheet.animate([{ transform: 'translate(7px, 5px) rotate(1.6deg)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'ease-out' });
    });
  }
  $('next').onclick = () => { if (at === pages.length - 1) return after(); turned(); show(at + 1); };
  $('previous').onclick = () => { if (at === 0) return before(); turned(); show(at - 1, true, true); };
  // On a phone, swipe the card.
  let from = null;
  sheet.addEventListener('touchstart', (e) => { from = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  sheet.addEventListener('touchend', (e) => {
    const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
    if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.6) (x < 0 ? $('next') : $('previous')).click();
  });
  show(0, false);
  return { show, get at() { return at; } };
}
