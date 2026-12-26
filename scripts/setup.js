// "npm run setup": installs both apps and creates backend/.env the first time.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 19) || (major === 22 && minor < 12)) {
  console.error(`Node ${process.versions.node} is too old. Install Node 22 (LTS) or newer from https://nodejs.org`);
  process.exit(1);
}

for (const folder of ['backend', 'frontend']) {
  console.log(`\nInstalling ${folder}...`);
  execSync('npm install --no-fund --no-audit', { cwd: folder, stdio: 'inherit' });
}

if (fs.existsSync('backend/.env')) {
  console.log('\nbackend/.env already exists, so it was not changed.');
} else {
  const secret = randomBytes(32).toString('hex');
  const example = fs.readFileSync('backend/.env.example', 'utf8');
  fs.writeFileSync('backend/.env', example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
  console.log('\nCreated backend/.env');
}

console.log(`
Next steps:
  1. Open backend/.env and type your MySQL password after DB_PASSWORD=
  2. Run database/workforce_setup.sql in MySQL Workbench
  3. npm run dev, then open http://localhost:5173
`);
