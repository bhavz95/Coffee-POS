// The menu a new site starts with. After that, it is edited at /setup.
// Layers run bottom to top: [colour, share of the glass].
const espresso = '#3b1d12', milk = '#dfc3a0', foam = '#fffaf0', cocoa = '#6b3423', crema = '#b9793f';

export const DEFAULTS = {
  rev: 0,
  drinks: [
    { id: 'espresso', name: 'Espresso', layers: [[espresso, 0.3], [crema, 0.06]] },
    { id: 'americano', name: 'Americano', layers: [['#4d281a', 0.8], [crema, 0.04]] },
    { id: 'latte', name: 'Latte', layers: [[espresso, 0.22], [milk, 0.55], [foam, 0.1]] },
    { id: 'cappuccino', name: 'Cappuccino', layers: [[espresso, 0.25], [milk, 0.27], [foam, 0.36]] },
    { id: 'flat-white', name: 'Flat white', layers: [[espresso, 0.32], [milk, 0.34], [foam, 0.05]] },
    { id: 'mocha', name: 'Mocha', layers: [[cocoa, 0.2], [espresso, 0.22], [milk, 0.33], [foam, 0.13]] },
    { id: 'chai', name: 'Chai latte', layers: [['#c4884a', 0.7], [foam, 0.16]] },
    { id: 'hot-chocolate', name: 'Hot chocolate', layers: [[cocoa, 0.72], [foam, 0.16]] },
  ],
  extras: [
    { id: 'sugar', name: 'Sugar', unit: 'tsp', color: '#ffffff' },
    { id: 'vanilla', name: 'Vanilla', unit: 'pump', color: '#f0c95a' },
    { id: 'lavender', name: 'Lavender', unit: 'pump', color: '#a48bd6' },
  ],
};
