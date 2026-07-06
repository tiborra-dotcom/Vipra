import 'dotenv/config';
import { createApp } from './src/app.js';
import { config } from './src/config.js';

const app = createApp();

app.listen(config.port, () => {
  console.log(`Vipra server → http://localhost:${config.port}`);
  console.log(`DB (${config.dbClient}) → ${config.dbPath}`);
});
