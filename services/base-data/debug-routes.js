'use strict';
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('data/base.db');

// Routes sample
const r = db.prepare('SELECT * FROM routes LIMIT 2').all();
console.log('Routes sample:', JSON.stringify(r, null, 2));

// Airline codes in routes
const codes = db.prepare('SELECT DISTINCT airline_code FROM routes LIMIT 5').all();
console.log('\nAirline codes in routes:');
for (const s of codes) {
  const a = db.prepare('SELECT iata, name, name_zh FROM airlines WHERE iata = ?').get(s.airline_code);
  console.log('  ' + s.airline_code + ' ->', a ? a.name + ' / ' + (a.name_zh || '') : 'NOT FOUND');
}

// Airport codes in routes
const apCodes = db.prepare('SELECT DISTINCT source_airport FROM routes LIMIT 5').all();
console.log('\nAirport codes in routes:');
for (const s of apCodes) {
  const a = db.prepare('SELECT iata_code, name, name_zh FROM airports WHERE iata_code = ?').get(s.source_airport);
  console.log('  ' + s.source_airport + ' ->', a ? a.name + ' / ' + (a.name_zh || '') : 'NOT FOUND');
}

// Equipment codes
const eqCodes = db.prepare("SELECT DISTINCT equipment FROM routes WHERE equipment IS NOT NULL LIMIT 5").all();
console.log('\nEquipment codes in routes:');
for (const s of eqCodes) {
  const p = db.prepare('SELECT iata_code, name, name_zh FROM planes WHERE iata_code = ?').get(s.equipment);
  console.log('  ' + s.equipment + ' ->', p ? p.name + ' / ' + (p.name_zh || '') : 'NOT FOUND');
}

// Check resources.js search config for routes
console.log('\n--- Search test ---');
const searchResult = db.prepare("SELECT * FROM routes WHERE airline_code LIKE '%AER%' OR source_airport LIKE '%AER%' LIMIT 3").all();
console.log('Search "AER":', searchResult.length, 'results');

// Check: is search working by airline name? It can't because routes table has no name fields
console.log('\nRoutes cols:', Object.keys(r[0] || {}));
