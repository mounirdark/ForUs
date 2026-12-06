'use strict';

const proteinFoods = [
  [/poulet|dinde/, 27], [/boeuf|steak|veau|agneau/, 25],
  [/saumon|thon|cabillaud|sardines?|poisson/, 22],
  [/oeufs?/, 13, 50], [/tofu/, 13], [/lentilles?|pois chiches?|haricots rouges?/, 8],
  [/skyr|fromage blanc/, 9], [/yaourt/, 4, 125], [/lait/, 3.3]
];
const fruitFoods = /\b(pommes?|poires?|bananes?|oranges?|clementines?|kiwis?|fraises?|framboises?|myrtilles?|raisins?|mangues?|ananas|peches?|abricots?|melons?|pasteques?)\b/;
const vegetableFoods = /\b(carottes?|tomates?|courgettes?|concombres?|brocolis?|epinards?|poivrons?|aubergines?|salades?|laitues?|choux?|haricots verts?|poireaux?|betteraves?|champignons?)\b/;
const richFoods = /\b(fritures?|frits?|frites?|chips|beurre|creme|mayonnaise|charcuterie|saucissons?|croissants?)\b/;
const numberFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

function mealParts(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replaceAll('œ', 'oe').split(/[,](?!\d)|[;\n]+|\s+et\s+|\s*\+\s*/).filter(part => part.trim());
}

function estimateNutrition(text) {
  const result = { protein: 0, fruit: 0, vegetable: 0, rich: 0, proteinUnknown: false, produceUnknown: false, unmatched: 0 };
  for (const part of mealParts(text)) {
    const quantity = part.match(/\b(\d+(?:[.,]\d+)?)\s*(kg|g|ml)\b/);
    const count = part.match(/^\s*(\d+)\s+(?!(?:kg|g|ml|de|bols?|portions?|cuilleres?)\b)/);
    const grams = quantity ? Number(quantity[1].replace(',', '.')) * (quantity[2] === 'kg' ? 1000 : 1) : null;
    const protein = proteinFoods.find(([pattern]) => pattern.test(part));
    const fruit = fruitFoods.test(part) && !/\b(jus|sirops?|confitures?|tartes?)\b|pommes? de terre/.test(part);
    const vegetable = vegetableFoods.test(part);
    const rich = richFoods.test(part);
    if (!protein && !fruit && !vegetable && !rich) result.unmatched++;
    if (protein) {
      const [, per100, unit] = protein;
      const weight = grams ?? (unit && count ? unit * Number(count[1]) : null);
      if (weight === null) result.proteinUnknown = true;
      else result.protein += weight * per100 / 100;
    }
    if (fruit || vegetable) {
      const wholeFruit = /\b(pommes?|poires?|bananes?|oranges?|kiwis?|clementines?|peches?)\b/.test(part);
      const portions = grams !== null ? grams / 90 : fruit && wholeFruit && count ? Number(count[1]) : null;
      if (portions === null || (fruit && vegetable)) result.produceUnknown = true;
      else result[fruit ? 'fruit' : 'vegetable'] += portions;
    }
    if (rich) result.rich++;
  }
  return result;
}

function nutritionSummary(text, weight) {
  const result = estimateNutrition(text);
  const produce = result.fruit + result.vegetable;
  let protein = result.protein
    ? 'Environ ' + numberFormat.format(result.protein) + ' g comptés. À comparer à ton repère (poids en kg × 0,83).'
    : 'Apport à estimer avec les quantités.';
  if (weight && result.protein) {
    const target = weight * 0.83;
    protein = 'Environ ' + numberFormat.format(result.protein) + ' g comptés sur un repère de ' +
      numberFormat.format(target) + ' g. ' + (result.protein >= target
        ? 'Repère atteint sur les quantités reconnues.'
        : 'Quantité reconnue sous le repère.');
  }
  const portions = produce >= 5 ? 'Repère de 5 portions atteint sur les quantités reconnues.'
    : result.produceUnknown || result.unmatched ? 'Repère de 5 portions à vérifier avec le détail des aliments et des quantités.'
    : 'Moins de 5 portions comptées pour le moment.';
  return [
    ['Protéines', protein + (result.proteinUnknown ? ' Certaines sources sont sans quantité.' : '')],
    ['Fruits et légumes', numberFormat.format(result.fruit) + ' portion(s) de fruits et ' +
      numberFormat.format(result.vegetable) + ' de légumes comptées. ' + portions],
    ['Matières grasses', result.rich ? 'Préparations riches repérées. Les portions et la recette déterminent l’apport total.'
      : 'Précise les sauces, huiles et modes de cuisson pour mieux évaluer l’apport.']
  ];
}

function showNutrition() {
  const container = document.querySelector('#nutrition');
  container.replaceChildren();
  const text = mealFields.map(([field]) => records.day[field] ?? '').join('\n').trim();
  if (!text) return;
  const heading = document.createElement('h3');
  heading.textContent = 'Bilan estimatif';
  const list = document.createElement('ul');
  const weight = document.querySelector('#weight');
  for (const [label, message] of nutritionSummary(text, weight.validity.valid ? weight.valueAsNumber : null)) {
    const item = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = label;
    item.append(name, ' · ' + message);
    list.append(item);
  }
  const note = document.createElement('small');
  note.textContent = 'Estimation sur les aliments reconnus et quantifiés. Détaille les ingrédients des plats composés pour affiner le bilan.';
  container.append(heading, list, note);
}
