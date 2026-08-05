const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('data/base.db');
const info = db.prepare("UPDATE logos SET url = REPLACE(url, 'http://pics.jijieji.com', '')").run();
console.log('Updated rows:', info.changes);
const sample = db.prepare('SELECT url FROM logos LIMIT 3').all();
sample.forEach(s => console.log(s.url));
db.close();
