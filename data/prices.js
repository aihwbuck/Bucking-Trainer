/* SAMPLE PRICES FOR THE MOCK-UP.
   Grade rules follow the mill price sheet's structure. The #1 Saw ($200) and
   #3 Saw ($125) prices match the sheet's chestnut oak column used earlier;
   the other prices are placeholders. Replace this file with the mill's
   current price sheet before the module is used for training. */
window.BUCK_PRICES = {
  label: "Sample prices · $ per thousand board feet, Doyle",
  source: "Placeholder values for the mock-up; to be replaced with the mill price sheet",
  grades: [
    { id: "P1", name: "#1 Prime", minSED: 18, minClear: 4, minLen: 10, maxLen: 16, price: 450, color: "#0b4a35" },
    { id: "P2", name: "#2 Prime", minSED: 16, minClear: 4, minLen: 8,  maxLen: 16, price: 320, color: "#17694b" },
    { id: "S1", name: "#1 Saw",   minSED: 14, minClear: 3, minLen: 8,  maxLen: 16, price: 200, color: "#2c8a63" },
    { id: "S2", name: "#2 Saw",   minSED: 12, minClear: 2, minLen: 8,  maxLen: 16, price: 160, color: "#52a67f" },
    { id: "S3", name: "#3 Saw",   minSED: 8,  minClear: 0, minLen: 8,  maxLen: 16, price: 125, color: "#7fbf9c" }
  ],
  pulp: { id: "PU", name: "Pulp", price: 0, color: "#c9ced3" },
  cull: { id: "CU", name: "Cull (rot)", price: 0, color: "#8b3a2b" }
};
