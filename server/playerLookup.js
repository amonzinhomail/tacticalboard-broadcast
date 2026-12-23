// Smart lineup parser + real internet football position lookup
// Sources (queried in parallel with timeouts & caching):
//  1. Portuguese Wikipedia API (great precision for Brazilian / Alagoano players)
//  2. English Wikipedia API (covers regional Brazilian players with EN stubs, e.g. Hereda, Matheus Albino)
//  3. TheSportsDB free API (key "123")
//  4. Classic Brazilian shirt-number heuristic (clearly tagged as 'estimado' when offline/unmatched)

const cache = new Map();

const NUMBER_ROLE_FALLBACK = {
  1: 'GOL', 12: 'GOL', 22: 'GOL', 23: 'GOL',
  2: 'LD', 6: 'LE', 16: 'LE',
  3: 'ZAG', 4: 'ZAG', 13: 'ZAG', 14: 'ZAG',
  5: 'VOL', 15: 'VOL', 8: 'MC', 18: 'MC', 10: 'MEI', 20: 'MEI',
  7: 'PD', 17: 'PD', 11: 'PE', 21: 'PE', 9: 'CA', 19: 'CA', 29: 'ATA',
};

const VALID_ROLES = ['GOL', 'ZAG', 'LD', 'LE', 'ALA', 'VOL', 'MC', 'MEI', 'MD', 'ME', 'PD', 'PE', 'CA', 'ATA'];

// Specificity score so "LD"/"MEI"/"CA" beats generic "ZAG"/"MC"/"ATA"
const ROLE_SPECIFICITY = {
  GOL: 10, LD: 9, LE: 9, ALA: 8, VOL: 8, PD: 9, PE: 9, MD: 8, ME: 8, MEI: 8, CA: 9,
  ZAG: 6, MC: 5, ATA: 4,
};

function stripAccents(s = '') {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function titleMatchesPlayer(title, playerName) {
  const t = stripAccents(title);
  const tokens = stripAccents(playerName)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['de', 'da', 'do', 'dos', 'das'].includes(w));
  if (tokens.length === 0) return false;
  return tokens.some((tok) => t.includes(tok));
}

function mapTextToRole(text = '') {
  const t = stripAccents(text);

  if (/\b(goleir[oa]|goalkeeper|keeper|\bgk\b|\bgol\b)\b/.test(t)) return 'GOL';
  if (/\b(lateral[- ]?direit[oa]|right[- ]?back|right wing[- ]?back|\brb\b|\bld\b)\b/.test(t)) return 'LD';
  if (/\b(lateral[- ]?esquerd[oa]|left[- ]?back|left wing[- ]?back|\blb\b|\ble\b)\b/.test(t)) return 'LE';
  if (/\b(ala[- ]?direit[oa]|ala[- ]?esquerd[oa]|\bala\b|wing[- ]?back)\b/.test(t)) return 'ALA';
  if (/\b(zagueir[oa]|defensor central|beque|centre[- ]?back|center[- ]?back|\bcb\b|\bzag\b)\b/.test(t)) return 'ZAG';
  if (/\b(volante|primeiro volante|segundo volante|meio[- ]?campista defensiv[oa]|defensive midf|\bcdm\b|\bvol\b)\b/.test(t)) return 'VOL';
  if (/\b(ponta[- ]?direit[oa]|atacante de lado direit[oa]|right wing|\brw\b|\bpd\b)\b/.test(t)) return 'PD';
  if (/\b(ponta[- ]?esquerd[oa]|atacante de lado esquerd[oa]|left wing|\blw\b|\bpe\b)\b/.test(t)) return 'PE';
  if (/\b(meia[- ]?direit[oa]|right midf|\brm\b|\bmd\b)\b/.test(t)) return 'MD';
  if (/\b(meia[- ]?esquerd[oa]|left midf|\blm\b|\bme\b)\b/.test(t)) return 'ME';
  if (/\b(meia[- ]?atacante|armador|attacking midf|\bcam\b|\bmei\b|meia[- ]?ofensiv[oa])\b/.test(t)) return 'MEI';
  if (/\b(centroavante|centre[- ]?forward|center[- ]?forward|striker|\bcf\b|\bst\b|\bca\b)\b/.test(t)) return 'CA';
  if (/\b(meio[- ]?campista|meia|central midf|\bcm\b|\bmc\b|midfielder)\b/.test(t)) return 'MC';
  if (/\b(atacante|ponta|forward|\bata\b|winger)\b/.test(t)) return 'ATA';
  if (/\blateral\b/.test(t)) return 'LD';
  if (/\b(defensor|defender)\b/.test(t)) return 'ZAG';
  return null;
}

function guessRoleByNumber(number) {
  return NUMBER_ROLE_FALLBACK[Number(number)] || 'MEI';
}

export function parseLineupText(rawText = '') {
  const lines = String(rawText).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parsed = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/^[\u2022•*]\s*/, '').replace(/\s+/g, ' ').trim();
    if (/^(titulares|reservas|banco|escala[cç][aã]o|time|jogadores)\s*:?$/i.test(line)) continue;

    let number = null;
    let rest = line;
    const mNumFirst = line.match(/^#?(\d{1,3})\s*[-–—.):|\t]+\s*(.+)$/) || line.match(/^#?(\d{1,3})\s+(.+)$/);
    if (mNumFirst) {
      number = Number(mNumFirst[1]);
      rest = mNumFirst[2].trim();
    } else {
      const mNumLast = line.match(/^(.+?)\s*(?:[-–—:(]\s*#?(\d{1,3})\s*\)?)$/);
      if (mNumLast) {
        rest = mNumLast[1].trim();
        number = Number(mNumLast[2]);
      }
    }

    let explicitRole = null;
    const mRoleParen = rest.match(/\(([^)]{2,25})\)\s*$/);
    if (mRoleParen) {
      const detected = mapTextToRole(mRoleParen[1]);
      if (detected) {
        explicitRole = detected;
        rest = rest.slice(0, mRoleParen.index).trim();
      }
    } else {
      const mRoleTrail = rest.match(/\s[-–—|/,]\s*([A-Za-zÀ-ÿ -]{2,22})$/);
      if (mRoleTrail) {
        const candidate = mRoleTrail[1].trim();
        const detected = VALID_ROLES.includes(candidate.toUpperCase())
          ? candidate.toUpperCase()
          : mapTextToRole(candidate);
        if (detected) {
          explicitRole = detected;
          rest = rest.slice(0, mRoleTrail.index).trim();
        }
      }
    }

    const name = rest.replace(/[-–—,:;|]+$/, '').trim().slice(0, 36);
    if (!name) continue;
    parsed.push({
      number: Number.isFinite(number) && number > 0 ? number : i + 1,
      name,
      explicitRole,
    });
  }

  return parsed;
}

async function fetchJsonWithTimeout(url, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'TacticalBoardBroadcast/1.0 (https://github.com/amonzinhomail/tacticalboard-broadcast)',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function lookupTheSportsDb(name) {
  const cleanName = stripAccents(name);
  const url = `https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(cleanName)}`;
  const data = await fetchJsonWithTimeout(url, 3800);
  const players = Array.isArray(data?.player) ? data.player : [];
  if (players.length === 0) return null;

  const soccer =
    players.find((p) => (p.strSport || '').toLowerCase() === 'soccer' && titleMatchesPlayer(p.strPlayer || '', name)) ||
    players.find((p) => (p.strSport || '').toLowerCase() === 'soccer');
  if (!soccer?.strPosition) return null;
  const role = mapTextToRole(soccer.strPosition);
  if (!role) return null;

  return {
    role,
    source: 'TheSportsDB',
    matchedName: soccer.strPlayer || name,
    detail: soccer.strPosition,
  };
}

async function lookupWikipedia(name, lang = 'pt') {
  const suffix = lang === 'pt' ? 'futebolista' : 'footballer';
  const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    `${name} ${suffix}`
  )}&srlimit=4&format=json&origin=*`;
  const searchData = await fetchJsonWithTimeout(searchUrl, 4000);
  const hits = searchData?.query?.search || [];
  if (hits.length === 0) return null;

  // Strictly match a Wikipedia title containing the player's name
  const matching = hits.filter((h) => titleMatchesPlayer(h.title, name));
  if (matching.length === 0) return null;

  const best =
    matching.find((h) =>
      /futebol|football|soccer|goleiro|zagueiro|lateral|volante|atacante|meio-camp|goalkeeper|defender|midfield|forward/i.test(
        `${h.title} ${h.snippet}`
      )
    ) || matching[0];

  const extractUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(
    best.title
  )}&format=json&origin=*`;
  const exData = await fetchJsonWithTimeout(extractUrl, 4000);
  const pages = Object.values(exData?.query?.pages || {});
  const extract = pages[0]?.extract || '';
  if (!extract) return null;

  const intro = extract.slice(0, 600);
  if (
    !/futebol|football|soccer|goleiro|zagueiro|lateral|volante|atacante|meia|goalkeeper|defender|midfield|forward|striker|winger/i.test(
      intro
    )
  ) {
    return null;
  }

  const atuaMatch = intro.match(/(?:atua como|joga como|plays as a?n?|acts as a?n?)\s+([^.;\n]{3,95})/i);
  const role = (atuaMatch && mapTextToRole(atuaMatch[1])) || mapTextToRole(intro);
  if (!role) return null;

  return {
    role,
    source: lang === 'pt' ? 'Wikipedia PT' : 'Wikipedia EN',
    matchedName: best.title,
    detail: atuaMatch ? atuaMatch[1].trim() : best.title,
  };
}

export async function lookupPlayerRole(name, number, teamName = '') {
  const cacheKey = `${stripAccents(name)}`;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  const [wikiPt, wikiEn, sportsDb] = await Promise.all([
    lookupWikipedia(name, 'pt'),
    lookupWikipedia(name, 'en'),
    lookupTheSportsDb(name),
  ]);

  const candidates = [wikiPt, wikiEn, sportsDb].filter(Boolean);
  if (candidates.length === 0) {
    return {
      role: guessRoleByNumber(number),
      source: 'estimado',
      matchedName: name,
      detail: `Estimado pelo nº ${number}`,
    };
  }

  // Prefer specific roles, and give Wikipedia PT a slight tie-breaker bonus for Brazilian players
  const score = (c) => {
    const base = ROLE_SPECIFICITY[c.role] || 0;
    const wikiPtBonus = c.source === 'Wikipedia PT' ? 2 : c.source === 'Wikipedia EN' ? 1 : 0;
    const genericPenalty = /^(defender|midfielder|forward)$/i.test(c.detail || '') ? -3 : 0;
    return base + wikiPtBonus + genericPenalty;
  };
  candidates.sort((a, b) => score(b) - score(a));
  const best = candidates[0];
  cache.set(cacheKey, best);
  void teamName;
  return best;
}

export async function parseAndEnrichLineup(rawText, teamName = '') {
  const parsed = parseLineupText(rawText);
  const results = [];
  const BATCH_SIZE = 4;

  for (let i = 0; i < parsed.length; i += BATCH_SIZE) {
    const batch = parsed.slice(i, i + BATCH_SIZE);
    const enriched = await Promise.all(
      batch.map(async (item) => {
        if (item.explicitRole) {
          return {
            number: item.number,
            name: item.name,
            role: item.explicitRole,
            source: 'texto',
            detail: 'Informado no texto',
          };
        }
        const found = await lookupPlayerRole(item.name, item.number, teamName);
        return {
          number: item.number,
          name: item.name,
          role: found.role,
          source: found.source,
          detail: found.detail,
        };
      })
    );
    results.push(...enriched);
  }

  return results;
}
