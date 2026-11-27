const CROP_TERMS = {
  paddy: ['paddy', 'rice', 'వరి', 'धान', 'चावल'],
  cotton: ['cotton', 'పత్తి', 'कपास'],
  chilli: ['chilli', 'chili', 'mirchi', 'మిర్చి', 'మిరప', 'मिर्च'],
  groundnut: ['groundnut', 'peanut', 'వేరుశనగ', 'मूंगफली'],
  maize: ['maize', 'corn', 'మొక్కజొన్న', 'మక్కజొన్న', 'मक्का']
};
const DAMAGE_TERMS = {
  flood: ['waterlogging', 'water logging', 'flood', 'వరద', 'ముంపు', 'నీట మునిగ', 'నీటిలో మునిగ', 'बाढ़', 'जलभराव'],
  hail: ['hailstorm', 'hail', 'వడగళ్ళ', 'వడగండ్ల', 'ఓల', 'ओले'],
  pest: ['pest', 'insect', 'worm', 'disease', 'పురుగు', 'తెగులు', 'రోగం', 'कीट', 'कीड़ा', 'बीमारी'],
  rain: ['heavy rain', 'unseasonal rain', 'rain', 'వర్ష', 'అకాల వర్షం', 'వాన', 'बारिश', 'बेमौसम बारिश'],
  drought: ['drought', 'dry spell', 'ఎండిపోయ', 'ఎండ', 'కరువు', 'నీరు లేక', 'सूखा', 'सूखे']
};
const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  ఒక: 1, ఒకటి: 1, ఒకటిన్నర: 1.5, రెండు: 2, మూడూ: 3, మూడు: 3, నాలుగు: 4, ఐదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9, పది: 10,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10
};
const ACRE_WORD = /^(?:acres?|ఎకరాలు?|ఎకరాల|ఎకరాల్లో|ఎకరములు?|एकड़|एकड)$/iu;
function findTerm(text, dictionary) {
  const entries = Object.entries(dictionary).flatMap(([key, words]) => words.map(word => ({ key, word: word.toLowerCase() })));
  entries.sort((a, b) => b.word.length - a.word.length);
  const match = entries.find(({ word }) => text.includes(word));
  return match ? match.key : null;
}
function extractArea(text) {
  const digit = text.match(/(\d+(?:\.\d+)?)\s*(?:acres?|ఎకరాలు?|ఎకరాల|ఎకరాల్లో|ఎకరం|एकड़|एकड)/iu);
  if (digit) return Number(digit[1]);
  const tokens = text.split(/[\s,.!?;:]+/u).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    if (ACRE_WORD.test(tokens[i]) && NUMBER_WORDS[tokens[i - 1]] != null) return NUMBER_WORDS[tokens[i - 1]];
  }
  return null;
}
function cleanPlace(value) {
  if (!value) return null;
  // Stop a captured place at the next report field or clause, rather than
  // accidentally copying the rest of the farmer's sentence into the field.
  const stop = /\s+(?:జిల్లా|గ్రామం|గ్రామము|నిన్న|మొన్న|ఈరోజు|ఈ రోజు|వర్షం|వర్ష|భారీ|మా|మన|పంట|ఎకరాలు?|ఎకరాల|ఎకరం|వల్ల|దెబ్బతింది|నాశనం|today|yesterday|district|village|rain|crop|acres?)\b/iu;
  const trimmed = String(value).trim().replace(stop, '').replace(/[,:;\s]+$/u, '');
  return trimmed ? trimmed.replace(/^(?:మా|మన|గ్రామం|జిల్లా)\s*/u, '').replace(/\s+/g, ' ') : null;
}
function extractPlace(text, label) {
  if (label === 'district') {
    const te = text.match(/([^\s,.\n;]+)\s+జిల్లా/u);
    const en = text.match(/(?:district)\s*[:\-]?\s*([^,.\n;]+)/iu);
    const hi = text.match(/([\p{L}]+)\s+ज़िला/u);
    return cleanPlace(te?.[1] || en?.[1] || hi?.[1] || null);
  }

  // Telugu commonly places the village name before the word గ్రామం:
  // "మాది వినుకొండ గ్రామం, కృష్ణా జిల్లా".
  const beforeMarker = text.match(/(?:మాది|మా\s+ఊరు|మా\s+గ్రామం)\s+([^,;.!?]+?)\s+గ్రామం/u);
  if (beforeMarker) return cleanPlace(beforeMarker[1]);

  // Also support "మా గ్రామం: మంగళగిరి, గుంటూరు జిల్లా" and English labels.
  const afterMarker = text.match(/(?:మా\s*)?గ్రామం\s*[:\-]?\s*([^,.\n;]+)/u)
    || text.match(/(?:village|గ్రామము)\s*[:\-]?\s*([^,.\n;]+)/iu);
  return afterMarker ? cleanPlace(afterMarker[1]) : null;
}
function toISODate(date) {
  const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,'0'), d = String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}
function extractIncidentDate(text, referenceDate = new Date()) {
  let offset = null;
  if (/(?:నిన్న|నిన్నటి|yesterday|कल)/iu.test(text)) offset = 1;
  else if (/(?:మొన్న|మొన్నటి|day before yesterday|परसों)/iu.test(text)) offset = 2;
  else if (/(?:ఈరోజు|ఈ రోజు|today|आज)/iu.test(text)) offset = 0;
  if (offset === null) return null;
  const date = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate() - offset);
  return toISODate(date);
}
function extractSeverity(text) {
  // Include common Telugu inflections: నాశనమైంది, నాశనం అయిపోయింది,
  // పూర్తిగా పాడైపోయింది and related farmer phrasing.
  if (/(?:పూర్తిగా\s*(?:దెబ్బతింది|నాశనమై(?:ంది|పోయింది)?|నాశనం(?:\s+అయిపోయింది|\s+అయ్యింది)?|పాడైపోయింది|పాడైంది)|పంట\s*పూర్తిగా\s*(?:దెబ్బతింది|నాశనమై|నాశనం|పాడై)|మొత్తం\s*పంట\s*(?:పోయింది|నాశనమైంది)|completely destroyed|total crop loss|completely damaged|पूरी तरह बर्बाद)/iu.test(text)) return 'complete';
  if (/(?:తీవ్రంగా|భారీగా|severely|severe damage|गंभीर)/iu.test(text)) return 'severe';
  if (/(?:కొంతవరకు|పాక్షికంగా|partially|moderate damage|आंशिक)/iu.test(text)) return 'moderate';
  if (/(?:స్వల్పంగా|కొద్దిగా|slightly|minor damage|हल्का)/iu.test(text)) return 'low';
  return null;
}

// Small, explicit demo lookup for a known mismatch raised during testing.
// This is not a complete village/district directory; unknown places are never
// flagged and farmer-entered values are never silently overwritten.
const VILLAGE_DISTRICT_HINTS = {
  'వినుకొండ': { district: 'పల్నాడు', aliases: ['కృష్ణా', 'గుంటూరు'] },
  'vinukonda': { district: 'Palnadu', aliases: ['Krishna', 'Guntur'] }
};
function normalizePlace(value) {
  return String(value || '').toLowerCase().normalize('NFC')
    .replace(/(?:\s+జిల్లా|\s+district)$/iu, '')
    .replace(/[.,;:]/g, '').trim();
}
function validateLocation(village, district) {
  const villageKey = normalizePlace(village);
  const districtKey = normalizePlace(district);
  const hint = VILLAGE_DISTRICT_HINTS[villageKey];
  if (!hint || !districtKey) return { valid: true, warning: null, suggestedDistrict: null };
  const expected = normalizePlace(hint.district);
  const aliases = hint.aliases.map(normalizePlace);
  if (districtKey === expected || districtKey === 'palnadu' || districtKey === 'పల్నాడు') {
    return { valid: true, warning: null, suggestedDistrict: null };
  }
  if (aliases.includes(districtKey)) {
    return {
      valid: false,
      warning: `${village} is listed in ${hint.district} district in this prototype's location check, but you entered ${district}. Please verify the village and district before submitting.`,
      suggestedDistrict: hint.district
    };
  }
  return { valid: true, warning: null, suggestedDistrict: null };
}

function extractReport(transcript, referenceDate = new Date()) {
  const text = String(transcript || '').toLowerCase().normalize('NFC').replace(/[\u200b-\u200d\ufeff]/g, ' ');
  return {
    crop: findTerm(text, CROP_TERMS),
    area: extractArea(text),
    damage: findTerm(text, DAMAGE_TERMS),
    village: extractPlace(text, 'village'),
    district: extractPlace(text, 'district'),
    incidentDate: extractIncidentDate(text, referenceDate),
    severity: extractSeverity(text)
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { extractReport, validateLocation };
