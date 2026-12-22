// npm run migrate  - brings an older database up to date (the server also does this by itself at every start)
require('dotenv').config();
require('../backend/services/migrate')().then(a => { console.log(a.length ? 'Applied: ' + a.join(', ') : 'Database is already up to date.'); process.exit(0); }).catch(e => { console.error('Failed: ' + e.message); process.exit(1); });
