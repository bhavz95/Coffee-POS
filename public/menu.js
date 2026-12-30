// Edit this list to change the menu. Layers run bottom to top: [colour, share of the glass].
const espresso = '#3b1d12', milk = '#dfc3a0', foam = '#fffaf0', cocoa = '#6b3423';

export const MENU = [
  { id: 'espresso', name: 'Espresso', layers: [[espresso, 0.3], ['#b9793f', 0.06]] },
  { id: 'americano', name: 'Americano', layers: [['#4d281a', 0.8], ['#b9793f', 0.04]] },
  { id: 'latte', name: 'Latte', layers: [[espresso, 0.22], [milk, 0.55], [foam, 0.1]] },
  { id: 'cappuccino', name: 'Cappuccino', layers: [[espresso, 0.25], [milk, 0.27], [foam, 0.36]] },
  { id: 'flat-white', name: 'Flat white', layers: [[espresso, 0.32], [milk, 0.34], [foam, 0.05]] },
  { id: 'mocha', name: 'Mocha', layers: [[cocoa, 0.2], [espresso, 0.22], [milk, 0.33], [foam, 0.13]] },
  { id: 'chai', name: 'Chai latte', layers: [['#c4884a', 0.7], [foam, 0.16]] },
  { id: 'hot-chocolate', name: 'Hot chocolate', layers: [[cocoa, 0.72], [foam, 0.16]] },
];

// Sweeteners and flavors, chosen in steps of 0.5 up to max.
// "1.5 pumps vanilla"
export const amount = (x, n) => `${n} ${n > 1 ? x.units : x.unit} ${x.name.toLowerCase()}`;

export const EXTRAS = [
  { id: 'sugar', name: 'Sugar', unit: 'tsp', units: 'tsp', max: 6, color: '#ffffff' },
  { id: 'vanilla', name: 'Vanilla', unit: 'pump', units: 'pumps', max: 6, color: '#f0c95a' },
  { id: 'lavender', name: 'Lavender', unit: 'pump', units: 'pumps', max: 6, color: '#a48bd6' },
];
