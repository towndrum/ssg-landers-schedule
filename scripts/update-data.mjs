// SSG 랜더스 일정 사이트 자동 업데이트
//  1) KBO 전체 경기 결과  → data/league.json   (TheSportsDB 무료 API)
//  2) SSG 랜더스 소식     → data/news.json     (구단 유튜브 + 구글 뉴스 RSS)
//  3) 인천 날씨 예보      → data/weather.json  (Open-Meteo, 키 필요 없음)
//  4) 캘린더 구독 파일    → ssg-landers-2027.ics
// 실행: node scripts/update-data.mjs   (Node 18 이상, 설치할 패키지 없음)

import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const API_KEY = process.env.SPORTSDB_KEY || '123';   // 무료 테스트 키
const LEAGUE_ID = '4830';                             // TheSportsDB KBO 리그 id
const DAYS_BACK = Number(process.env.DAYS_BACK || 3); // 며칠 전까지 다시 확인할지 (놓친 날 보충은 Actions 에서 크게 넣어 실행)
const YT_CHANNEL = 'UCt8iRtgjVqm5rJHNl1TUojg';         // SSG랜더스 공식 유튜브
const NEWS_QUERY = 'SSG 랜더스';
const STADIUM = { lat: 37.4370, lon: 126.6932 };      // 인천 SSG 랜더스필드

const TEAMS = [
  ['SSG', /SSG/i], ['키움', /Kiwoom/i], ['두산', /Doosan/i], ['롯데', /Lotte/i], ['삼성', /Samsung/i],
  ['한화', /Hanwha/i], ['KIA', /\bKia\b|KIA/i], ['LG', /\bLG\b/i], ['NC', /\bNC\b/i], ['KT', /\bKT\b/i],
];
const VENUE = { 인천: '인천 SSG 랜더스필드', 수원: '수원 KT 위즈파크', 창원: '창원 NC 파크', 사직: '부산 사직야구장', 광주: '광주-기아 챔피언스 필드', 잠실: '서울 잠실야구장', 고척: '서울 고척스카이돔', 대구: '대구 삼성 라이온즈 파크', 대전: '대전 한화생명 볼파크' };

const pad = n => String(n).padStart(2, '0');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJSON = async (p, d) => { try { return JSON.parse(await readFile(new URL(p, ROOT), 'utf8')); } catch { return d; } };
// 'updated' 만 바뀐 경우에는 파일을 다시 쓰지 않아요 (쓸데없는 커밋 방지)
async function save(p, obj) {
  const old = await readJSON(p, null);
  const strip = o => JSON.stringify({ ...(o || {}), updated: null });
  if (old && strip(old) === strip(obj)) { console.log(`${p}: 변경 없음`); return false; }
  obj.updated = new Date().toISOString();
  await writeFile(new URL(p, ROOT), JSON.stringify(obj, null, 1) + '\n');
  console.log(`${p}: 저장`);
  return true;
}
const kstDay = (offset = 0) => { const d = new Date(Date.now() + 9 * 3600e3 - offset * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
function toKST(date, time) {
  const t = /^\d{2}:\d{2}/.test(time || '') ? time.slice(0, 5) : null;
  if (!date || !t) return { date, time: '' };
  const k = new Date(new Date(`${date}T${t}:00Z`).getTime() + 9 * 3600e3);
  if (isNaN(k)) return { date, time: '' };
  return { date: `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`, time: `${pad(k.getUTCHours())}:${pad(k.getUTCMinutes())}` };
}
const teamKo = name => (TEAMS.find(([, re]) => re.test(name || '')) || [null])[0];

async function getText(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (ssg-schedule-updater)' } });
      if (r.ok) return await r.text();
      console.warn(`HTTP ${r.status} ${url}`);
    } catch (e) { console.warn(`${e.message} ${url}`); }
    await sleep(3000);
  }
  return null;
}

// ---------- 1) 리그 경기 결과 ----------
async function eventsOn(day) {
  const base = `https://www.thesportsdb.com/api/v1/json/${API_KEY}/eventsday.php?d=${day}`;
  let t = await getText(`${base}&l=${LEAGUE_ID}`);
  let ev = t ? (JSON.parse(t).events || []) : [];
  if (!ev.length) { // 리그 id 로 안 나오면 야구 전체에서 KBO 만 골라요
    await sleep(2500);
    t = await getText(`${base}&s=Baseball`);
    ev = t ? (JSON.parse(t).events || []) : [];
  }
  return ev.filter(e => String(e.idLeague) === LEAGUE_ID || /KBO|Korea/i.test(e.strLeague || ''));
}
function toGame(e) {
  const home = teamKo(e.strHomeTeam), away = teamKo(e.strAwayTeam);
  if (!home || !away) return null;
  const { date, time } = e.dateEventLocal
    ? { date: e.dateEventLocal, time: (e.strTimeLocal || '').slice(0, 5) }
    : toKST(e.dateEvent, e.strTime);
  if (!date) return null;
  const status = String(e.strStatus || '').trim();
  const g = { date, home, away };
  if (/^\d{2}:\d{2}$/.test(time) && time !== '00:00') g.time = time;
  const num = v => (v === null || v === undefined || v === '' ? null : Number(v));
  const hs = num(e.intHomeScore), as = num(e.intAwayScore);
  if (/postpon|cancel|abandon|rain|suspend/i.test(status)) g.st = 'rain';
  else if (hs !== null && as !== null && !/^(NS|not started|scheduled|TBD)$/i.test(status) && !/progress|live|inning|^IN\d/i.test(status)) { g.st = 'end'; g.hs = hs; g.as = as; }
  return g;
}
async function updateLeague() {
  const league = await readJSON('data/league.json', { games: {} });
  league.games ||= {};
  for (let i = -1; i <= DAYS_BACK; i++) {          // -1 = 내일(시작 시간 미리 받기)
    const day = kstDay(i);
    for (const e of await eventsOn(day)) {
      const g = toGame(e);
      if (g) league.games[String(e.idEvent)] = { ...(league.games[String(e.idEvent)] || {}), ...g };
    }
    await sleep(2500);                               // 무료 키: 분당 30회 제한
  }
  league.games = Object.fromEntries(Object.entries(league.games).sort((a, b) => (a[1].date + a[0]).localeCompare(b[1].date + b[0])));
  await save('data/league.json', league);
  return league;
}

// ---------- 2) 구단 소식 ----------
const unxml = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').trim();
const tag = (x, t) => unxml((x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1]);
async function updateNews() {
  const items = [];
  const yt = await getText(`https://www.youtube.com/feeds/videos.xml?channel_id=${YT_CHANNEL}`);
  for (const e of (yt || '').split('<entry>').slice(1, 11)) {
    const id = tag(e, 'yt:videoId');
    if (id) items.push({ kind: 'video', title: tag(e, 'title'), link: `https://www.youtube.com/watch?v=${id}`, source: 'SSG랜더스 유튜브', date: tag(e, 'published') });
  }
  const gn = await getText(`https://news.google.com/rss/search?q=${encodeURIComponent(NEWS_QUERY)}&hl=ko&gl=KR&ceid=KR:ko`);
  for (const it of (gn || '').split('<item>').slice(1, 16)) {
    const src = tag(it, 'source');
    let title = tag(it, 'title');
    if (src && title.endsWith(' - ' + src)) title = title.slice(0, -(src.length + 3));
    const link = tag(it, 'link');
    if (title && /^https:\/\//.test(link)) items.push({ kind: 'news', title, link, source: src || '뉴스', date: new Date(tag(it, 'pubDate')).toISOString() });
  }
  if (!items.length) { console.warn('소식을 하나도 못 받아서 기존 파일을 그대로 둬요'); return; }
  items.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  await save('data/news.json', { items: items.slice(0, 20) });
}

// ---------- 3) 날씨 ----------
async function updateWeather() {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${STADIUM.lat}&longitude=${STADIUM.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FSeoul&forecast_days=10`;
  const t = await getText(url);
  if (!t) return;
  const d = JSON.parse(t).daily;
  if (!d?.time) return;
  const days = {};
  d.time.forEach((day, i) => { days[day] = { code: d.weather_code[i], tmax: Math.round(d.temperature_2m_max[i]), tmin: Math.round(d.temperature_2m_min[i]), pop: d.precipitation_probability_max[i] }; });
  await save('data/weather.json', { place: '인천 SSG 랜더스필드', days });
}

// ---------- 4) 캘린더 구독 파일 ----------
function expand(schedule) {
  const out = [];
  for (const s of schedule.series) {
    for (let d = new Date(s.from + 'T00:00:00Z'); d <= new Date(s.to + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1))
      out.push({ id: d.toISOString().slice(0, 10), home: s.home, opp: s.opp, venue: s.venue });
  }
  return out;
}
async function writeICS(league) {
  const schedule = await readJSON('data/schedule.json', null);
  if (!schedule) return;
  const ov = (await readJSON('data/overrides.json', {})).games || {};
  const byDate = {};
  for (const g of Object.values(league.games || {})) if (g.home === 'SSG' || g.away === 'SSG') byDate[g.date] = g;
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SSG Landers 2027//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:SSG 랜더스 2027', 'X-WR-TIMEZONE:Asia/Seoul', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Seoul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'TZNAME:KST', 'END:STANDARD', 'END:VTIMEZONE'];
  for (const g of expand(schedule)) {
    const lg = byDate[g.id] || {}, o = ov[g.id] || {};
    const time = /^\d{2}:\d{2}$/.test(o.time || '') ? o.time : lg.time || '';
    let st = o.st ?? lg.st ?? '', ss = o.ss, os = o.os;
    if (ss === undefined && lg.st === 'end') { ss = lg.home === 'SSG' ? lg.hs : lg.as; os = lg.home === 'SSG' ? lg.as : lg.hs; }
    const res = st === 'rain' ? ' 취소' : st === 'end' && ss != null ? ` ${ss > os ? '승' : ss < os ? '패' : '무'} ${ss}:${os}` : '';
    const ymd = g.id.replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:ssg2027-${g.id}@landers-schedule`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`);
    if (time) {
      const [h, m] = time.split(':').map(Number), eh = h + 3;
      L.push(`DTSTART;TZID=Asia/Seoul:${ymd}T${pad(h)}${pad(m)}00`, `DTEND;TZID=Asia/Seoul:${ymd}T${pad(Math.min(eh, 23))}${pad(eh > 23 ? 59 : m)}00`);
    } else {
      const n = new Date(g.id + 'T00:00:00Z'); n.setUTCDate(n.getUTCDate() + 1);
      L.push(`DTSTART;VALUE=DATE:${ymd}`, `DTEND;VALUE=DATE:${n.toISOString().slice(0, 10).replace(/-/g, '')}`);
    }
    L.push(`SUMMARY:${esc(`SSG ${g.home ? 'vs' : '@'} ${g.opp} (${g.home ? '홈' : '원정'})${res}`)}`, `LOCATION:${esc(VENUE[g.venue] || g.venue)}`);
    const desc = [time ? '' : '경기 시간 미정', o.tv && '중계: ' + o.tv, o.memo].filter(Boolean).join('\n');
    if (desc) L.push(`DESCRIPTION:${esc(desc)}`);
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  const text = L.join('\r\n') + '\r\n';
  const file = new URL('ssg-landers-2027.ics', ROOT);
  const old = await readFile(file, 'utf8').catch(() => '');
  const norm = s => s.replace(/DTSTAMP:\d+T\d+Z/g, '');
  if (norm(old) !== norm(text)) { await writeFile(file, text); console.log('ssg-landers-2027.ics: 저장'); }
  else console.log('ssg-landers-2027.ics: 변경 없음');
}

// ---------- 실행 ----------
const only = process.argv[2]; // 'league' | 'news' | 'weather' | 'ics' 하나만 돌리고 싶을 때
const run = async (name, fn) => { if (!only || only === name) { try { return await fn(); } catch (e) { console.error(`${name} 실패:`, e); } } };
const league = (await run('league', updateLeague)) || await readJSON('data/league.json', { games: {} });
await run('news', updateNews);
await run('weather', updateWeather);
await run('ics', () => writeICS(league));
