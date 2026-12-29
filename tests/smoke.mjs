import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1, 'expected one inline application script');
new vm.Script(scripts[0][1], { filename: 'index.html inline script' });

assert.match(html, /<option value="bot">Bot token<\/option>/);
assert.match(html, /<option value="user">User token<\/option>/);
assert.match(html, /maxRateLimitRetries=3/);
assert.match(html, /AbortController\(\)/);
assert.match(html, /async function fetchDiscord/);
assert.match(html, /fetchDiscord\(w\.url\+query/);
assert.match(html, /Request timed out/);
assert.match(html, /Forget token/);
assert.ok(html.includes('id="mProfiles"'));
assert.ok(html.includes('function switchProfile'));
assert.ok(html.includes('profileFields'));
assert.ok(html.includes('p?p.label'));
assert.ok(html.includes('id="mSenderProfiles"'));
assert.ok(html.includes('function renderSenderProfiles'));
assert.ok(html.includes('senderProfiles'));
assert.ok(html.includes("name:'Discord'"));
assert.ok(html.includes('id="whsearch"'));
assert.ok(html.includes('No webhooks match this search'));
assert.match(html, /schemaVersion:1/);
assert.match(html, /function validWebhookUrl/);
assert.match(html, /store\.webhooks\.some\(x=>x\.url===w\.url\)/);
assert.doesNotMatch(html, /localStorage\.setItem\([^)]*(?:auth|rawTok|token)/i);

const start = html.indexOf('function validWebhookUrl');
const end = html.indexOf('function safeBackupTemplate', start);
assert.ok(start >= 0 && end > start, 'webhook validator must exist');
const validatorSource = html.slice(start, end);
const context = { URL };
vm.runInNewContext(validatorSource + ';globalThis.validWebhookUrl=validWebhookUrl;', context);
const valid = context.validWebhookUrl;
assert.equal(valid('https://discord.com/api/webhooks/123456/abc_DEF-123'), true);
assert.equal(valid('https://discordapp.com/api/v10/webhooks/123456/abc_DEF-123'), true);
assert.equal(valid('http://discord.com/api/webhooks/123456/token'), false);
assert.equal(valid('https://discord.com.attacker.example/api/webhooks/123456/token'), false);
assert.equal(valid('https://discord.com/api/webhooks/123456/token?x=1'), false);
assert.equal(valid('https://discord.com/api/webhooks/123456/token/extra'), false);


const pagesWorkflow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
assert.match(pagesWorkflow, /workflows:\s*\["Validate"\][\s\S]*?types:\s*\[completed\][\s\S]*?branches:\s*\[main, beta\]/);
assert.match(pagesWorkflow, /workflow_run\.conclusion == 'success'/);
assert.match(pagesWorkflow, /workflow_run\.event == 'push'/);
assert.match(pagesWorkflow, /status=completed/);
assert.match(pagesWorkflow, /select\(\.conclusion == "success" and \.event == "push"\)/);
assert.match(pagesWorkflow, /main_sha="\$HEAD_SHA"/);
assert.match(pagesWorkflow, /beta_sha="\$HEAD_SHA"/);
assert.match(pagesWorkflow, /A newer successful beta validation exists/);
assert.match(pagesWorkflow, /A newer successful main validation exists/);
assert.match(pagesWorkflow, /ref: \$\{\{ steps\.resolve\.outputs\.main_sha \}\}/);
assert.match(pagesWorkflow, /ref: \$\{\{ steps\.resolve\.outputs\.beta_sha \}\}/);
assert.doesNotMatch(pagesWorkflow, /^  push:/m, 'Pages must not deploy directly from an unvalidated push');

console.log('Smoke tests passed: inline JS syntax, token modes, bounded requests, backup validation, and Pages workflow safety.');
