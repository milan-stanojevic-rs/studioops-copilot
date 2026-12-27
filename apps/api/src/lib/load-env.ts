import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Every script runs from apps/api. Deployed containers have no .env file.
const envFile = resolve('../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
