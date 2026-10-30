// Publish a verified build without ever writing into an existing release directory.
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const asar = require('@electron/asar');
const root = path.resolve(__dirname, '..');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
async function main() {
  const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8')), version = pkg.version;
  if (!/^\d+\.\d+\.0$/.test(version)) throw new Error('Use a new minor release version.');
  const releases = path.join(root, 'release'), target = path.join(releases, version);
  if (await fs.stat(target).catch(() => null)) throw new Error(`Release ${version} already exists. Published releases cannot be overwritten.`);
  const previous = (await fs.readdir(releases)).filter(v => /^\d+\.\d+\.\d+$/.test(v)).map(v => v.split('.').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).at(-1);
  if (previous && version !== `${previous[0]}.${previous[1] + 1}.0`) throw new Error('Use the next Windows minor version.');
  const build = path.resolve(root, pkg.build.directories.output);
  if (build !== path.join(root, 'build', 'windows-candidate')) throw new Error('Build only in build/windows-candidate, never directly into release.');
  const name = `Peach-Music-${version}-Windows-x64.zip`, archive = path.join(build, name), bundle = path.join(build, 'win-unpacked/resources/app.asar');
  const packed = JSON.parse(asar.extractFile(bundle, 'package.json').toString());
  if (packed.version !== version) throw new Error('The built app version does not match package.json.');
  const bytes = await fs.readFile(archive), zip = new AdmZip(bytes);
  if (!zip.test()) throw new Error('ZIP integrity verification failed.');
  if (hash(zip.readFile('resources/app.asar')) !== hash(await fs.readFile(bundle))) throw new Error('The archive differs from the tested application bundle.');
  if (zip.getEntries().some(e => /^(Data|Music|Covers|Backups)\//i.test(e.entryName))) throw new Error('Personal data must not be included in the release.');
  if (!zip.readAsText('START-HERE.txt').includes(`PEACH MUSIC ${version}`)) throw new Error('The packaged upgrade instructions have the wrong version.');
  const docs = [`WINDOWS-${version}.md`, 'VERIFICATION.md', 'BACKUP-FORMAT.md', 'RELEASES.md'];
  for (const doc of docs) await fs.access(path.join(root, 'docs', doc));
  const record = { version, platform: 'windows-x64', bytes: bytes.length, sha256: hash(bytes), appAsarSha256: hash(await fs.readFile(bundle)), extractedBytes: zip.getEntries().reduce((n, e) => n + e.header.size, 0) };
  if (process.argv.includes('--check')) { console.log(JSON.stringify(record, null, 2)); return; }
  const staging = await fs.mkdtemp(path.join(releases, '.staging-windows-'));
  await fs.copyFile(archive, path.join(staging, name));
  for (const doc of docs) await fs.copyFile(path.join(root, 'docs', doc), path.join(staging, doc));
  await fs.writeFile(path.join(staging, 'SHA256.txt'), `${record.sha256}  ${name}\n`);
  await fs.writeFile(path.join(staging, 'release.json'), JSON.stringify(record, null, 2) + '\n');
  if (await fs.stat(target).catch(() => null)) throw new Error(`Release appeared during packaging. Candidate remains in ${staging}.`);
  await fs.rename(staging, target);
  console.log(path.join(target, name));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
