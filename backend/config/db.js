require('dotenv').config();
const mysql = require('mysql2/promise');
module.exports = mysql.createPool({
  ...require('./dbOptions')(), database: process.env.DB_NAME,
  waitForConnections: true, connectionLimit: 10, decimalNumbers: true, dateStrings: true, timezone: '+05:30'
});
