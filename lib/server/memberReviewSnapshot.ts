import 'server-only';
import { guides } from '@/data/guide-contributions.json';
import { fieldLabels } from '@/lib/contributions/change-contract';
import { contributionIntentLabels, contributionTypeLabels, type ContributionSubmission } from '@/lib/contributions/schema';
import { getContributionCities } from './contributionCities';

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[’']/g, '').trim();

function destination(s: ContributionSubmission, issue: number, prUrl: string) {
  if (s.type === 'university') return `/universities/${s.universitySlug}#review-${issue}-heading`;
  if (s.type === 'avoid') return '/avoid';
  if (s.type === 'tip') return guides.some(guide => guide.sourceIssueNumber === issue) ? '/guide' : prUrl;
  const target = s.existingEdit?.target;
  const cityName = normalize(s.city.split(/[，,/（(]/)[0]).replace(/\s+\p{Script=Han}.*$/u, '');
  const cities = getContributionCities().filter(city => city.country === s.region);
  const matches = cities.flatMap(city => {
    if (target ? target.city !== city.slug :
      ![city.slug, city.nameEn, 'name' in city ? city.name : '伦敦'].some(value => normalize(value) === cityName)) return [];
    const places = s.type === 'attraction' ? city.attractions ?? []
      : target?.category === 'cafe' ? city.cafes ?? []
      : target ? city.restaurants : [...city.restaurants, ...(city.cafes ?? [])];
    return places.filter(place => target ? place.id === target.id : normalize(place.name) === normalize(s.name))
      .map(place => ({city, place}));
  });
  // A webhook may run on a build preceding the new city. Never guess between namesakes.
  if (matches.length !== 1) return prUrl;
  const {city, place} = matches[0];
  const cafe = city.cafes?.some(item => item === place);
  if (city.slug === 'london') {
    if (s.type === 'attraction') return '/london/attractions';
    return cafe ? '/london/cafes' : `/london/restaurants?restaurant=${place.slug}`;
  }
  const page = `/${s.region === 'uk' ? 'othercities' : 'europa'}/${city.slug}`;
  return s.type === 'attraction' ? page : `${page}?${cafe ? 'cafe-q' : 'q'}=${encodeURIComponent(place.name)}`;
}

/** Use the approved private Issue revision, not later edits to the same place. */
export function memberReviewSnapshot(s: ContributionSubmission, issue: number, prUrl: string) {
  const university = s.type === 'university';
  const folder = university ? `universities/${s.universitySlug}/review-${issue}` : String(issue);
  const images = s.imageKeys.map((_, i) => `/contributions/${folder}/${i+1}.webp`);
  const lines = s.intent === 'image' ? [`补充了 ${images.length} 张图片`]
    : s.existingEdit ? s.existingEdit.changes.map(({field, after}) => `${fieldLabels[field]}：${after || '（清空）'}`)
    : [s.details, s.recommendReason && '推荐原因：' + s.recommendReason,
      s.recommendSignatures && '推荐菜：' + s.recommendSignatures, s.price && '价位：' + s.price,
      s.universityPros && '优点：' + s.universityPros, s.universityCons && '缺点：' + s.universityCons];
  return {
    p_title: s.name, p_city: s.city, p_body: lines.filter(Boolean).join('\n'),
    p_context: [contributionTypeLabels[s.type].split(' / ')[0], contributionIntentLabels[s.intent],
      university ? s.studyProgram : s.city, s.studyYear].filter(Boolean).join(' · '),
    p_href: destination(s, issue, prUrl), p_images: images,
    p_rating: university && s.rating !== null ? s.rating * 2 : null,
  };
}
