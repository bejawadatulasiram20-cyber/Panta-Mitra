const assert = require('node:assert/strict');
const { extractReport, validateLocation } = require('../public/extract.js');
const ref = new Date(2026, 10, 27);
const cases = [
  ['Two acres of paddy drying after rain', { crop: 'paddy', area: 2, damage: 'rain' }],
  ['Three acres of cotton damaged by hail', { crop: 'cotton', area: 3, damage: 'hail' }],
  ['2.5 acres maize flood', { crop: 'maize', area: 2.5, damage: 'flood' }],
  ['మా వరి పంట రెండు ఎకరాలు వర్షం వల్ల పాడైంది', { crop: 'paddy', area: 2, damage: 'rain' }],
  ['మిర్చి పంటకు తెగులు వచ్చింది', { crop: 'chilli', area: null, damage: 'pest' }],
  ['मेरी चार एकड़ मिर्च की फसल में कीड़ा लग गया', { crop: 'chilli', area: 4, damage: 'pest' }],
  ['మొక్కజొన్న పంట ఐదు ఎకరాలు కరువు వల్ల నష్టపోయింది', { crop: 'maize', area: 5, damage: 'drought' }],
  ['No crop information here', { crop: null, area: null, damage: null }],
  ['నా పత్తి పంట 3 ఎకరాల్లో వడగండ్ల వల్ల దెబ్బతింది', { crop: 'cotton', area: 3, damage: 'hail' }],
  ['వరి పంట రెండు ఎకరాల భూమిలో నీట మునిగింది', { crop: 'paddy', area: 2, damage: 'flood' }],
  ['మా మిరప పంట ఐదు ఎకరాలు ఎండిపోయింది', { crop: 'chilli', area: 5, damage: 'drought' }],
  ['My rice crop has water logging in 1.5 acres', { crop: 'paddy', area: 1.5, damage: 'flood' }],
  ['मेरी कपास की फसल दो एकड़ में बारिश से खराब हुई', { crop: 'cotton', area: 2, damage: 'rain' }],
  ['Groundnut crop affected by insects', { crop: 'groundnut', area: null, damage: 'pest' }],
  ['मक्का की फसल चार एकड़ में सूखे से प्रभावित', { crop: 'maize', area: 4, damage: 'drought' }],
  ['మా వరి పంటకు అకాల వర్షం వచ్చింది', { crop: 'paddy', area: null, damage: 'rain' }],
  ['మా గ్రామం మంగళగిరి, గుంటూరు జిల్లా. నిన్న భారీ వర్షం వల్ల 3 ఎకరాల మిరప పంట పూర్తిగా దెబ్బతింది.', { crop: 'chilli', area: 3, damage: 'rain', village: 'మంగళగిరి', district: 'గుంటూరు', incidentDate: '2026-11-26', severity: 'complete' }],
  ['వరి పంట ఈరోజు వర్షం వల్ల 2 ఎకరాల్లో కొంతవరకు దెబ్బతింది', { crop: 'paddy', area: 2, damage: 'rain', incidentDate: '2026-11-27', severity: 'moderate' }],
  ['మా గ్రామం: తెనాలి, కృష్ణా జిల్లా. మొన్న 1 ఎకరం పత్తి పంట తీవ్రంగా దెబ్బతింది', { crop: 'cotton', area: 1, village: 'తెనాలి', district: 'కృష్ణా', incidentDate: '2026-11-25', severity: 'severe' }],
  ['మాది వినుకొండ గ్రామం కృష్ణా జిల్లా నిన్న వచ్చిన భారీ వర్షం వల్ల మా వరి పంట 5 ఎకరాలు దెబ్బతింది', { crop: 'paddy', area: 5, damage: 'rain', village: 'వినుకొండ', district: 'కృష్ణా', incidentDate: '2026-11-26' }],
  ['మాది కృష్ణా జిల్లా నిన్న వచ్చిన భారీ వర్షం వల్ల మా వరి పంట 5 ఎకరాలు దెబ్బతింది', { crop: 'paddy', area: 5, damage: 'rain', village: null, district: 'కృష్ణా', incidentDate: '2026-11-26' }],
];
cases.push(
  ['మా వరి పంట 2 ఎకరాలు వర్షం వల్ల పూర్తిగా నాశనమైంది', { crop: 'paddy', area: 2, damage: 'rain', severity: 'complete' }],
  ['మిరప పంట 3 ఎకరాలు పూర్తిగా నాశనం అయిపోయింది', { crop: 'chilli', area: 3, severity: 'complete' }],
  ['మా వరి పంట 5 ఎకరాలు పూర్తిగా పాడైపోయింది', { crop: 'paddy', area: 5, severity: 'complete' }]
);
for (const [input, expected] of cases) {
  const actual = extractReport(input, ref);
  for (const [key, value] of Object.entries(expected)) assert.equal(actual[key], value, `${input} => ${key}`);
}
assert.equal(validateLocation('వినుకొండ', 'కృష్ణా').valid, false);
assert.equal(validateLocation('వినుకొండ', 'కృష్ణా').suggestedDistrict, 'పల్నాడు');
assert.equal(validateLocation('వినుకొండ', 'పల్నాడు').valid, true);
assert.equal(validateLocation('మంగళగిరి', 'గుంటూరు').warning, null);
console.log(`${cases.length} extraction tests and 4 location validation tests passed.`);
