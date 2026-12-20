#!/usr/bin/env node
// The key pair that signs video links (CloudFront signed URLs). The private key lives only in SSM Parameter Store as a
// SecureString (CloudFormation cannot create one, so this script does); the public key is written to
// infra/keys/video-public.pem, which is committed and read by infra/app.py at synth time.
//
//   node infra/video-keys.mjs ensure [--profile <p>] [--region <r>]   create the pair if the parameter is missing;
//                                                                   write the public key if the file is missing
//   node infra/video-keys.mjs rotate [--profile <p>] [--region <r>]   a new pair: old links stop working after the deploy
//
// The private key is written to a temporary file only for the `aws ssm put-parameter` call (file:// keeps it off the
// command line) and removed right after. It is never printed and never written inside the repository.
import { spawnSync } from 'node:child_process';
import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PARAMETER = '/musicabc/video-signing-key';
export const PUBLIC_FILE = fileURLToPath(new URL('./keys/video-public.pem', import.meta.url));

function awsArgs(argv) {
  const out = [];
  for (const flag of ['--profile', '--region']) {
    const i = argv.indexOf(flag);
    if (i >= 0 && argv[i + 1]) out.push(flag, argv[i + 1]);
  }
  return out;
}

function aws(args, extra) {
  const r = spawnSync('aws', [...args, ...extra], { encoding: 'utf8' }); // aws.exe on Windows; no shell, so no quoting
  if (r.error) throw new Error(`the AWS CLI could not be run: ${r.error.message}`);
  return { ok: r.status === 0, out: r.stdout || '', err: r.stderr || '' };
}

/** A new RSA 2048 pair (CloudFront accepts 2048-bit RSA keys), PEM encoded. */
export function newPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

/** The public key of a private PEM. */
export function publicOf(privatePem) {
  return createPublicKey(createPrivateKey(privatePem)).export({ type: 'spki', format: 'pem' });
}

function readPrivate(extra) {
  const r = aws(['ssm', 'get-parameter', '--name', PARAMETER, '--with-decryption', '--query', 'Parameter.Value', '--output', 'text'], extra);
  if (r.ok) return r.out.trim();
  if (/ParameterNotFound/.test(r.err)) return null;
  throw new Error(`reading ${PARAMETER} failed: ${r.err.trim()}`);
}

function storePrivate(privatePem, extra, overwrite) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'musicabc-key-'));
  const file = path.join(dir, 'k.pem');
  try {
    fs.writeFileSync(file, privatePem, { mode: 0o600 });
    const args = ['ssm', 'put-parameter', '--name', PARAMETER, '--type', 'SecureString', '--value', `file://${file}`,
      '--description', 'Music ABC: private key that signs video links (CloudFront)'];
    if (overwrite) args.push('--overwrite');
    const r = aws(args, extra);
    if (!r.ok) throw new Error(`storing ${PARAMETER} failed: ${r.err.trim()}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writePublic(pem) {
  fs.mkdirSync(path.dirname(PUBLIC_FILE), { recursive: true });
  fs.writeFileSync(PUBLIC_FILE, pem.replace(/\r\n/g, '\n'));
}

function main(argv) {
  const cmd = argv[0];
  const extra = awsArgs(argv);
  if (cmd === 'ensure') {
    const existing = readPrivate(extra);
    if (existing) {
      const pub = publicOf(existing);
      if (!fs.existsSync(PUBLIC_FILE) || fs.readFileSync(PUBLIC_FILE, 'utf8').trim() !== pub.trim()) {
        writePublic(pub);
        console.log(`video-keys: wrote ${path.relative(process.cwd(), PUBLIC_FILE)} from the stored key (commit it)`);
      } else console.log('video-keys: the signing key is in place');
      return;
    }
    const { publicKey, privateKey } = newPair();
    storePrivate(privateKey, extra, false);
    writePublic(publicKey);
    console.log(`video-keys: created ${PARAMETER} and ${path.relative(process.cwd(), PUBLIC_FILE)} (commit the public key)`);
  } else if (cmd === 'rotate') {
    const { publicKey, privateKey } = newPair();
    storePrivate(privateKey, extra, true);
    writePublic(publicKey);
    console.log('video-keys: new key pair stored; deploy now (infra/deploy.ps1), then commit the public key. Old links stop working.');
  } else {
    console.error('usage: node infra/video-keys.mjs ensure|rotate [--profile <p>] [--region <r>]');
    process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`video-keys: ${e.message}`); process.exit(1); }
}
