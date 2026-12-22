module.exports = { apps: [{ name: 'grocery', script: 'backend/server.js', max_memory_restart: '300M', env: { NODE_ENV: 'production' } }] };
