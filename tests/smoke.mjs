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
assert.match(html, /if\(!validWebhookUrl\(url\)\)/, 'manual webhook entry must use the strict validator');
assert.doesNotMatch(html, /const WH_RE=/, 'permissive webhook matcher must not return');
assert.match(html, /store\.webhooks\.some\(x=>x\.url===w\.url\)/);
assert.doesNotMatch(html, /localStorage\.setItem\(['"](?:auth|rawTok|token)['"]/i);
assert.match(html, /whsender_bot_token_session/);
assert.match(html, /whsender_bot_token_remembered/);
assert.match(html, /sessionStorage\.setItem\(SESSION_KEY,rawTok\)/);
assert.match(html, /localStorage\.setItem\(REMEMBER_KEY,rawTok\)/);
assert.match(html, /result&&result\.ok&&result\.bot&&rawTok===submittedToken/, 'only a verified bot-token login may be persisted');
assert.match(html, /Validating saved bot token/, 'stored bot tokens must be validated on startup');
assert.match(html, /result\.status===401/, 'rejected stored credentials must be cleared');
assert.match(html, /Channel chat history/);
assert.match(html, /Read Message History permissions/);
assert.match(html, /flags:32768/);
assert.match(html, /type:17,components/);
assert.match(html, /type:10,content/);
assert.match(html, /aria-label="General log"/);
assert.match(html, /<span>General log<\/span>/);
assert.match(html, /whsender_activity_log/);
assert.match(html, /View details/);
assert.match(html, /discordCode/);
assert.match(html, /httpStatus:r\.status/);
assert.match(html, /Gateway connection failed/);
assert.match(html, /gatewayCloseCode:code/);
assert.match(html, /responseBody:/);
assert.match(html, /activity-details/);

const validatorMatch = /function validWebhookUrl\(value\)\{\n[\s\S]*?\n\}/.exec(html);
assert.ok(validatorMatch, 'webhook validator must exist');
const validatorSource = validatorMatch[0];
const context = { URL };
vm.runInNewContext(validatorSource + ';globalThis.validWebhookUrl=validWebhookUrl;', context);
const valid = context.validWebhookUrl;
assert.equal(valid('https://discord.com/api/webhooks/123456/abc_DEF-123'), true);
assert.equal(valid('https://discordapp.com/api/v10/webhooks/123456/abc_DEF-123'), true);
assert.equal(valid('http://discord.com/api/webhooks/123456/token'), false);
assert.equal(valid('https://discord.com.attacker.example/api/webhooks/123456/token'), false);
assert.equal(valid('https://discord.com/api/webhooks/123456/token?x=1'), false);
assert.equal(valid('https://discord.com/api/webhooks/123456/token/extra'), false);
assert.equal(valid('https://discord.com:8443/api/webhooks/123456/token'), false);
assert.equal(valid('https://attacker@discord.com/api/webhooks/123456/token'), false);


const errorFormatterStart = html.indexOf('const errMsg=e=>{');
const errorFormatterEnd = html.indexOf('\n};', errorFormatterStart);
assert.ok(errorFormatterStart >= 0 && errorFormatterEnd > errorFormatterStart, 'general Discord error formatter must exist');
const errorFormatterSource = html.slice(errorFormatterStart, errorFormatterEnd + 3);
const errorContext = {};
vm.runInNewContext(errorFormatterSource + ';globalThis.errMsg=errMsg;', errorContext);
assert.match(errorContext.errMsg({ net: true }), /normal browser tab/);
assert.match(errorContext.errMsg({ net: true }), /Developer Tools/);
assert.match(errorContext.errMsg({ timeout: true }), /timed out/);
assert.match(errorContext.errMsg({ status: 401 }), /rejected the token/);
assert.match(errorContext.errMsg({ status: 403 }), /permissions and channel access/);
assert.equal(errorContext.errMsg({}), 'An unexpected error occurred while contacting Discord. Check Developer Tools → Console for details.');
assert.ok(html.includes("console.warn('[Discord API] Request failed before a response was received.'"), 'network failures must log safe diagnostics without credentials');


assert.match(html, /Loading guild data from Discord Gateway/);
assert.match(html, /const missing=picked\.filter\(g=>!gatewayById\.has\(g\.id\)\)/, 'REST fallback must be limited to guilds missing from Gateway data');
assert.match(html, /gatewayGuilds\(rawTok,auth\.startsWith\('Bot '\)\)/, 'initial guild metadata must use the existing Gateway identify flow');
assert.doesNotMatch(html, /if\(failed===picked\.length\|\|chFailed===picked\.length\)/, 'Gateway must not be gated behind total REST failure');

console.log('Smoke tests passed: inline JS syntax, token modes, request diagnostics, bounded requests, and backup URL validation.');

assert.match(html, /Live Gateway connection/);
assert.match(html, /MESSAGE_CREATE/);
assert.match(html, /HEARTBEAT_ACK|case 11/);
assert.match(html, /resume_gateway_url/);
assert.match(html, /connecting=false;openSocket\(\)/);
assert.match(html, /resume_gateway_url/);

assert.match(html, /id="build-version"/);
assert.match(html, /DEV BUILD 2027\.01\.02\.[a-f0-9]{16}/);
assert.doesNotMatch(html, /BUILD_VERSION/, 'build version placeholder must be replaced');
assert.match(html, /live-connecting/);
assert.match(html, /MAX_RECONNECT_ATTEMPTS=8/);
assert.match(html, /heartbeatInterval=helloInterval/);

assert.match(html, /id="chatView"/);
assert.match(html, /id="chatMessages"/);
assert.match(html, /id="chatbtn"/);
assert.match(html, /whsender:message-create/);
assert.match(html, /whsender:message-update/);
assert.match(html, /whsender:message-delete-bulk/);
assert.match(html, /chat-badge/);
assert.match(html, /roleColor/);

assert.match(html, /id="chatbtn"[^>]*>LIVE<\/button>/, 'chat control must be the live-status button');
assert.doesNotMatch(html, /id="chatLiveBtn"|id="chatRefresh"|id="chatOlder"|id="chatClose"|id="chatContentIntent"/, 'optional chat toolbar controls must be removed');
assert.match(html, /live-connected/);
assert.match(html, /messages\.addEventListener\('scroll'/, 'chat history must be scroll-driven');
assert.match(html, /async function refreshLatest\(\)/, 'scrolling to the latest message must refresh history');
assert.match(html, /async function loadOlder\(\)/, 'scrolling up must load older messages');
