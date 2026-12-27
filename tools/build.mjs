// Turns the full archive (data/attacks.json) into small files the page can load quickly.
// Run it after any change to the archive: node tools/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { sectorGroup, countryCode, cleanPlace } from './clean.mjs';

const file = (path) => new URL(`../${path}`, import.meta.url), read = (path) => JSON.parse(readFileSync(file(path), 'utf8'));
const archive = read('data/attacks.json'), first = new Map(read('test/original-78.json').map((a) => [a.who + a.date, a]));
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false && !(Array.isArray(v) && !v.length)));

const backed = [], review = [], details = Array.from({ length: 12 }, () => ({}));
for (const a of archive) {
  const original = a.dataset === 'existing' ? first.get(a.who + a.date) : null, needsReview = !a.source_checked_publication_layer;
  const light = some({
    id: a.id, date: a.date, monthOnly: a.date_precision === 'month', who: a.who, kind: a.kind, country: countryCode(a), lat: a.lat, lon: a.lon,
    place: cleanPlace(a.place), spot: a.map_anchor_type, sector: sectorGroup(a.sector), strong: !a.publication_review_required, review: needsReview,
    group: a.related_campaign, story: Boolean(original), address: Boolean(a.organization_location)
  });
  (needsReview ? review : backed).push(light);
  const links = [], seen = new Set([a.url]);
  const add = (name, url, note) => { if (url && !seen.has(url)) { seen.add(url); links.push(some({ name, url, note })); } };
  if (original && original.url !== a.url) add(original.source, original.url, 'first source used here');
  for (const s of a.additional_sources ?? []) add(s.source, s.url);
  for (const s of a.source_urls ?? []) typeof s === 'string' ? add(new URL(s).hostname.replace('www.', ''), s) : add(s.source ?? s.name ?? 'Another source', s.url);
  add(a.primary_reference_title, a.primary_reference_url);
  for (const s of a.comparitech_source_ledger ?? []) add(s.publisher_domain ?? 'Source ledger entry', s.url, 'from the Comparitech source ledger');
  add('Tracker page', a.source_tracker);
  const c = a.comparitech_impact ?? {};
  details[Number(a.date.slice(5, 7)) - 1][a.id] = some({
    what: a.what, blamed: a.blamed, source: a.source, url: a.url, basis: a.date_basis, tier: a.evidence_tier, check: a.link_check, sector: a.sector?.replace(/\s*\n\s*/g, '; ').trim(),
    links, dataset: a.dataset, confirmation: a.comparitech_confirmation_level, grade: a.comparitech_evidence_grade, note: a.review_note, reportedTo: a.reporting_jurisdiction, reportedOn: a.regulatory_report_date,
    index: a.source_specificity === 'general_index_or_homepage',
    impact: a.impact_value ? some({ n: a.impact_value, unit: a.impact_unit, status: a.impact_status }) : a.affected_low || a.affected_high ? some({ n: a.affected_low, to: a.affected_high, unit: a.affected_unit, status: a.affected_kind })
      : c.records_affected ? { n: c.records_affected, unit: 'records', status: 'reported' } : a.impact_records ? { n: a.impact_records, unit: 'records', status: 'reported' } : a.washington_residents_affected ? { n: a.washington_residents_affected, unit: 'Washington residents', status: 'reported' } : undefined,
    address: a.organization_location && some({ city: a.organization_location.city, country: a.organization_location.country_code, type: a.organization_location.location_type, url: a.organization_location.source_url })
  });
}
const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`;
writeFileSync(file('data/reports.json'), lines(backed));
writeFileSync(file('data/review.json'), lines(review));
details.forEach((d, i) => writeFileSync(file(`data/details/${String(i + 1).padStart(2, '0')}.json`), JSON.stringify(d)));
console.log(`${backed.length} source-backed, ${review.length} waiting for review, ${backed.filter((x) => x.strong).length} with stronger evidence`);
