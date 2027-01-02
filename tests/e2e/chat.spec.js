import { test, expect } from '@playwright/test';

test('bot chat refreshes by pull, resolves mentions, displays server tags and restores webhook context actions', async ({ page }) => {
  const guildId = '123456789012345678';
  const channelId = '223456789012345678';
  const roleId = '323456789012345678';
  const userId = '423456789012345678';
  let userLookupRequests = 0;
  const appUserId = '523456789012345678';
  const history = [
    {
      id: '623456789012345678',
      channel_id: channelId,
      guild_id: guildId,
      author: { id: userId, username: 'role-user', global_name: 'Role User', avatar: null, bot: false },
      content: 'Historical message <@423456789012345678> <@&323456789012345678> <t:1798797600:R>',
      timestamp: '2027-01-01T10:00:00.000Z',
      edited_timestamp: '2027-01-01T10:01:00.000Z',
      attachments: [],
      embeds: [],
      components: []
    },
    {
      id: '723456789012345678',
      channel_id: channelId,
      guild_id: guildId,
      author: { id: appUserId, username: 'test-app', global_name: 'Test App', avatar: null, bot: true },
      application_id: '823456789012345678',
      content: 'Application message',
      timestamp: '2027-01-01T10:02:00.000Z',
      edited_timestamp: null,
      attachments: [],
      embeds: [],
      components: [],
      poll: { question: { text: 'Which option?' }, answers: [{ answer_id: 1, poll_media: { text: 'Option A' } }, { answer_id: 2, poll_media: { text: 'Option B' } }], expiry: '2027-01-03T10:00:00.000Z', duration: 24, results: { is_finalized: false, answer_counts: [{ id: 1, count: 7, me_voted: true }, { id: 2, count: 3, me_voted: false }] } }
    }
  ];
  history.push({
    id: '823456789012345679', channel_id: channelId, guild_id: guildId,
    webhook_id: '923456789012345678', author: { id: '923456789012345678', username: 'Editable Webhook', bot: true },
    content: 'Editable webhook message', timestamp: '2027-01-01T10:04:00.000Z',
    attachments: [], embeds: [], components: []
  });
  const filler = Array.from({ length: 47 }, (_, i) => ({
    id: String(923456789012340000 + i), channel_id: channelId, guild_id: guildId,
    author: { id: userId, username: 'role-user', global_name: 'Role User', avatar: null, bot: false },
    content: 'Filler history message ' + i + ' — enough content to make the chat timeline scroll.',
    timestamp: new Date(Date.parse('2027-01-01T09:59:00.000Z') + i * 1000).toISOString(),
    attachments: [], embeds: [], components: []
  }));
  history.push(...filler);
  const olderHistory = Array.from({ length: 50 }, (_, i) => ({
    id: String(823456789012340000 + i), channel_id: channelId, guild_id: guildId,
    author: { id: userId, username: 'role-user', global_name: 'Role User', avatar: null, bot: false },
    content: 'Older history message ' + i,
    timestamp: new Date(Date.parse('2027-01-01T09:50:00.000Z') + i * 1000).toISOString(),
    attachments: [], embeds: [], components: []
  }));
  let historyRequests = 0;
  let olderRequests = 0;
  const replyRequests = [];
  const webhookReplyRequests = [];

  await page.addInitScript(({ guildId, channelId }) => {
    const webhook = {
      url: 'https://discord.com/api/webhooks/923456789012345678/fake-webhook-token',
      channelId,
      whName: 'Test Webhook',
      channelName: 'test-channel',
      guildName: 'Test Guild'
    };
    const profile = {
      id: 'profile-chat-test',
      label: 'Default',
      webhooks: [webhook],
      avatars: [],
      wh: 0,
      av: 0,
      name: 'Discord'
    };
    localStorage.setItem('whsender2', JSON.stringify({
      webhooks: [webhook],
      avatars: [],
      wh: 0,
      av: 0,
      name: 'Discord',
      profiles: [profile],
      activeProfileId: profile.id
    }));

    class FakeWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      constructor(url) {
        this.url = url;
        this.readyState = FakeWebSocket.CONNECTING;
        window.__fakeGateway = this;
        setTimeout(() => {
          this.readyState = FakeWebSocket.OPEN;
          if (this.onopen) this.onopen();
          if (this.onmessage) this.onmessage({ data: JSON.stringify({ op: 10, d: { heartbeat_interval: 45000 } }) });
        }, 0);
      }
      send(raw) {
        const packet = JSON.parse(raw);
        if (packet.op === 2) {
          setTimeout(() => {
            if (this.onmessage) this.onmessage({
              data: JSON.stringify({
                op: 0,
                t: 'READY',
                s: 1,
                d: { session_id: 'fake-session', resume_gateway_url: 'wss://gateway.discord.gg' }
              })
            });
          }, 0);
        }
      }
      close(code = 1000, reason = '') {
        this.readyState = FakeWebSocket.CLOSED;
        if (this.onclose) this.onclose({ code, reason, wasClean: true });
      }
    }
    window.WebSocket = FakeWebSocket;
    window.__emitGateway = (type, data) => {
      if (window.__fakeGateway && window.__fakeGateway.onmessage) {
        window.__fakeGateway.onmessage({ data: JSON.stringify({ op: 0, t: type, s: 2, d: data }) });
      }
    };
  }, { guildId, channelId });

  await page.route('https://discord.com/api/webhooks/923456789012345678/fake-webhook-token?wait=true', async route => {
    const payload = route.request().postDataJSON();
    webhookReplyRequests.push(payload);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      id: '923456789012345671', channel_id: channelId, guild_id: guildId,
      webhook_id: '923456789012345678', author: { id: '923456789012345678', username: 'Test Webhook', bot: true },
      content: payload.content, timestamp: '2027-01-02T04:00:00.000Z', attachments: [], embeds: [], components: []
    }) });
  });

  await page.route('https://discord.com/api/webhooks/923456789012345678/fake-webhook-token/messages/**', async route => {
    const method = route.request().method();
    if (method === 'PATCH') {
      const body = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...history[2], ...body, edited_timestamp: '2027-01-02T02:00:00.000Z' }) });
    } else if (method === 'DELETE') {
      await route.fulfill({ status: 204, body: '' });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(history[2]) });
    }
  });

  await page.route('https://discord-webhook-editor-rest-proxy.nicozeronico.workers.dev/api/v10/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path === '/api/v10/users/@me') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'bot-user', username: 'TestBot' }) });
    } else if (path === '/api/v10/users/@me/guilds') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: guildId, name: 'Test Guild', icon: null }]) });
    } else if (path === '/api/v10/gateway/bot') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: 'wss://gateway.discord.gg' }) });
    } else if (path === '/api/v10/guilds/' + guildId + '/channels') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: channelId, guild_id: guildId, name: 'test-channel', type: 0, position: 0 }]) });
    } else if (path === '/api/v10/guilds/' + guildId + '/webhooks') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    } else if (path === '/api/v10/channels/' + channelId + '/webhooks' && route.request().method() === 'POST') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: '723456789012345681', token: 'created-webhook-token', name: 'Webhook Editor', channel_id: channelId }) });
    } else if (path === '/api/v10/channels/' + channelId) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: channelId, guild_id: guildId, name: 'test-channel' }) });
    } else if (path === '/api/v10/channels/' + channelId + '/messages' && route.request().method() === 'POST') {
      const payload = route.request().postDataJSON();
      replyRequests.push(payload);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: '923456789012345670', channel_id: channelId, guild_id: guildId,
        author: { id: 'bot-user', username: 'TestBot', bot: true }, content: payload.content,
        message_reference: payload.message_reference, timestamp: '2027-01-02T03:00:00.000Z',
        attachments: [], embeds: [], components: []
      }) });
    } else if (path === '/api/v10/channels/' + channelId + '/messages') {
      if (url.searchParams.has('before')) {
        olderRequests++;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(olderHistory) });
      } else {
        historyRequests++;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(history) });
      }
    } else if (path === '/api/v10/users/' + userId) {
      userLookupRequests++;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: userId, username: 'role-user', global_name: 'Role User', primary_guild: { identity_guild_id: guildId, identity_enabled: true, tag: 'DISC', badge: 'test-badge' } }) });
    } else if (path === '/api/v10/guilds/' + guildId) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: guildId,
          approximate_presence_count: 12,
          approximate_member_count: 240,
          roles: [
            { id: guildId, name: '@everyone', position: 0, color: 0 },
            { id: roleId, name: 'Admin', position: 10, color: 16711680 }
          ]
        })
      });
    } else if (path === '/api/v10/guilds/' + guildId + '/members/search') {
      const query = (url.searchParams.get('query') || '').toLowerCase();
      const matches = query.includes('role') ? [{ nick: 'Role Nick', roles: [roleId], user: { id: userId, username: 'role-user', global_name: 'Role User', avatar: null } }] : [];
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(matches) });
    } else if (path.startsWith('/api/v10/guilds/' + guildId + '/members/')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ roles: path.endsWith('/' + userId) ? [roleId] : [], nick: path.endsWith('/' + userId) ? 'Role Nick' : null, avatar: null, user: { id: userId, username: 'role-user', global_name: 'Role User', avatar: null } })
      });
    } else {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'not mocked' }) });
    }
  });

  await page.goto('/');
  await expect(page.locator('#feed')).toHaveClass(/chat-mode/);
  await expect(page.locator('#chatView')).toHaveClass(/open/);
  await expect(page.locator('#log')).toBeHidden();
  await expect(page.locator('#chatTitle')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('whsender:gateway-status', { detail: { connected: false, connecting: true } })));
  await expect(page.locator('#chatbtn')).toHaveClass(/live-connecting/);
  await expect.poll(() => page.locator('#chatbtn').evaluate(el => getComputedStyle(el, '::after').backgroundColor)).toBe('rgb(250, 166, 26)');
  await page.locator('#setbtn').click();
  await page.locator('#tokbtn').click();
  await page.locator('#toktype').selectOption('bot');
  await page.locator('#tok').fill('fake-test-token');
  await page.locator('#tokgo').click();
  await expect(page.locator('#tokstat')).toContainText('Signed in as TestBot');
  await page.locator('#mToken [data-close]').click();

  await expect(page.locator('#chatMessages')).toContainText('Historical message');
  await expect(page.locator('#chatMessages .poll')).toContainText('10 votes');
  await expect(page.locator('#chatMessages .poll-answer-count').first()).toHaveText('7 · 70%');
  await expect.poll(() => page.evaluate(() => { const cache = JSON.parse(localStorage.getItem('whsender_chat_cache_v1') || '{}'); return Object.values(cache).reduce((n, entry) => n + (entry.messages || []).length, 0); })).toBeGreaterThan(0);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('whsender:gateway-status', { detail: { connected: false, connecting: false } })));
  await expect(page.locator('#chatbtn')).toHaveClass(/live-disconnected/);
  await expect.poll(() => page.evaluate(() => !!window.__fakeGateway)).toBe(false);
  await page.locator('#chatbtn').click();
  await expect(page.locator('#chatbtn')).toHaveClass(/live-connected/);
  await expect(page.locator('#chatbtn')).toHaveText('LIVE');
  await page.locator('#setbtn').click();
  await expect(page.locator('#chatLiveAutoConnect')).not.toBeChecked();
  await expect(page.locator('#chatQuickReplyDefault')).toHaveValue('bot');
  await page.locator('#botChannelsLoad').click();
  await expect(page.locator('#botChannelsList')).toContainText('# test-channel');
  await expect(page.locator('#botChannelsList')).toContainText('Manage Webhooks available · 0 existing');
  await page.locator('#botChannelsList').getByText('Create bot webhook').click();
  await expect(page.locator('#botChannelsStatus')).toContainText('Created a bot webhook');
  await expect.poll(() => page.evaluate(() => { const saved = JSON.parse(localStorage.getItem('whsender2') || '{}'); return saved.webhooks?.some(w => w.whName === 'Webhook Editor') && saved.wh === 0; })).toBe(true);
  await expect(page.locator('#chanlist .ch')).toHaveCount(2);
  await page.locator('#botChannelsList').getByText('Hide').click();
  await expect(page.locator('#botChannelsList')).toContainText('Hidden channels');
  await page.locator('#botChannelsList').getByText('Unhide').click();
  await expect(page.locator('#botChannelsList')).toContainText('# test-channel');
  await page.locator('#mSettings [data-close]').click();
  const connectedRequestCount = historyRequests;
  await page.locator('#chatMessages').evaluate(el => {
    const touch = (type, y) => { const point = new Touch({ identifier: 3, target: el, clientX: 20, clientY: y }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [point], changedTouches: [point] })); };
    el.scrollTop = 0; touch('touchstart', 100); touch('touchmove', 190); touch('touchend', 190);
  });
  await expect.poll(() => historyRequests).toBe(connectedRequestCount + 1);
  const bottomPullCount = historyRequests;
  await page.locator('#chatMessages').evaluate(el => {
    const touch = (type, y) => { const point = new Touch({ identifier: 4, target: el, clientX: 20, clientY: y }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [point], changedTouches: [point] })); };
    el.scrollTop = el.scrollHeight; touch('touchstart', 190); touch('touchmove', 160); touch('touchmove', 130); touch('touchmove', 100);
  });
  await expect.poll(async () => Number.parseFloat(await page.locator('#chatPullRefreshBottom').evaluate(el => getComputedStyle(el).height))).toBeGreaterThan(64);
  await expect.poll(async () => Number.parseFloat(await page.locator('#chatPullRefreshBottom').evaluate(el => getComputedStyle(el).height))).toBeLessThan(66);
  await expect(page.locator('#chatMessages')).toHaveCSS('transform', /matrix\(1, 0, 0, 1, 0, -64\.8\)/);
  await page.locator('#chatMessages').evaluate(el => { const point = new Touch({ identifier: 4, target: el, clientX: 20, clientY: 100 }); el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [point] })); });
  await expect.poll(() => historyRequests).toBe(bottomPullCount + 1);
  await expect(page.locator('#chatLiveBtn, #chatRefresh, #chatOlder, #chatClose, #chatContentIntent, #chatConnection, #chatStatus, #logbtn, #setbtn2')).toHaveCount(0);
  await page.locator('#message').click();
  await page.locator('#message').pressSequentially('@Editable');
  await expect(page.locator('#mentionPicker')).toBeHidden();
  await expect(page.locator('#mentionPicker')).not.toContainText('Editable Webhook');
  await page.locator('#message').fill('');
  await page.locator('#message').pressSequentially('@Role');
  await expect(page.locator('#mentionPicker')).toBeVisible();
  await expect(page.locator('#mentionPicker')).toContainText('@Role Nick · Member');
  await page.locator('#message').press('Enter');
  await expect(page.locator('#message')).toHaveText('@Role Nick ');
  await expect(page.locator('#message [data-mention-token="<@423456789012345678>"]')).toHaveText('@Role Nick');
  await expect.poll(() => page.evaluate(() => getText())).toBe('<@423456789012345678> ');
  await page.locator('#message').fill('Composer preview remains available in live chat');
  await expect(page.locator('#preview')).toBeVisible();
  await page.locator('#message').fill('');
  await expect(page.locator('#preview')).toBeHidden();
  await expect(page.locator('#chatMessages .chat-badge.role')).toHaveCount(0);
  await expect(page.locator('#chatMessages .chat-badge.app').first()).toHaveText('APP');
  await expect(page.locator('#chatMessages .chat-badge.app').first()).toHaveCSS('background-color', 'rgb(78, 80, 88)');
  await expect(page.locator('#chatMessages .chat-badge.app').nth(1)).toHaveCSS('background-color', 'rgb(36, 128, 70)');
  await expect(page.locator('#chatMessages .chat-badge.webhook')).toHaveCount(0);
  await expect(page.locator('#sub')).toHaveText('12 Online');
  const historical = page.locator('#chatMessages .chat-message').filter({ hasText: 'Historical message' });
  await expect(page.locator('#chatMessages .chat-message .nm').first()).toHaveText('Role Nick');
  await expect(historical.locator('.body .mention').nth(0)).toHaveText('@Role Nick');
  await expect(historical.locator('.body .mention').nth(0)).toHaveCSS('color', 'rgb(255, 0, 0)');
  await expect(historical.locator('.body .mention-avatar').first()).toHaveCount(1);
  await expect(historical.locator('.body .mention').nth(1)).toHaveText('@Admin');
  await expect(historical.locator('.body .mention').nth(2)).toHaveText(/ago|yesterday/);
  await expect.poll(() => userLookupRequests).toBeGreaterThan(0);
  await expect(page.locator('#chatMessages .server-tag').first()).toHaveText('DISC');
  await expect(page.locator('#chatMessages .server-tag-badge').first()).toHaveAttribute('src', 'https://cdn.discordapp.com/guild-tag-badges/' + guildId + '/test-badge.png?size=32');
  await page.evaluate(userId => window.__emitGateway('PRESENCE_UPDATE', { user: { id: userId }, activities: [{ name: 'Minecraft', type: 0 }] }), userId);
  await expect(historical.locator('.body .mention').first()).toHaveAttribute('title', 'Playing Minecraft');
  await expect(page.locator('#chatMessages .edited')).toHaveCount(1);
  await expect(page.locator('#chatMessages .chat-message').first().locator('.nm')).toHaveCSS('color', 'rgb(255, 0, 0)');

  await page.evaluate(({ channelId, messageId }) => {
    window.__emitGateway('MESSAGE_UPDATE', {
      id: messageId,
      channel_id: channelId,
      edited_timestamp: '2027-01-01T10:03:00.000Z',
      content: 'Application message edited live'
    });
  }, { channelId, messageId: history[1].id });
  await expect(page.locator('#chatMessages')).toContainText('Application message edited live');

  await page.evaluate(({ channelId, messageId }) => {
    window.__emitGateway('MESSAGE_DELETE', { id: messageId, channel_id: channelId, guild_id: '123456789012345678' });
  }, { channelId, messageId: history[0].id });
  await expect(page.locator('#chatMessages .chat-deleted')).toHaveText('(deleted)');

  await page.locator('#chatMessages').evaluate(el => {
    el.style.height = '240px';
    el.style.flex = 'none';
    el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event('scroll'));
    el.scrollTop = 0;
    el.dispatchEvent(new Event('scroll'));
    if (el.scrollHeight <= el.clientHeight) throw new Error('chat fixture did not overflow');
  });
  await expect.poll(() => olderRequests).toBe(1);
  await expect(page.locator('#chatMessages')).toContainText('Older history message');
  const refreshCountBeforePull = historyRequests;
  await page.locator('#chatMessages').evaluate(el => {
    el.scrollTop = 0;
    const point = new Touch({ identifier: 1, target: el, clientX: 20, clientY: 100 });
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [point], changedTouches: [point] }));
    const moved = new Touch({ identifier: 1, target: el, clientX: 20, clientY: 190 });
    el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [moved], changedTouches: [moved] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: [moved] }));
  });
  await expect.poll(() => historyRequests).toBe(refreshCountBeforePull + 1);

  await page.locator('#chatbtn').click();
  await expect(page.locator('#chatbtn')).toHaveClass(/live-disconnected/);
  await expect(page.locator('#chatView')).toHaveClass(/open/);
  const disconnectedPullCount = historyRequests;
  await page.locator('#chatMessages').evaluate(el => {
    const touch = (type, y) => {
      const point = new Touch({ identifier: 2, target: el, clientX: 20, clientY: y });
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [point], changedTouches: [point] }));
    };
    el.scrollTop = 0;
    touch('touchstart', 100);
    touch('touchmove', 150);
    const indicator = document.querySelector('#chatPullRefresh');
    if (!indicator?.querySelector('.chat-pull-refresh-pill') || !indicator.querySelector('.chat-pull-refresh-icon')) throw new Error('pull indicator pill and arrow were not rendered');
    if (Math.abs(parseFloat(indicator?.style.height || '0') - 36) > 0.1) throw new Error('pull buffer did not apply the expected resistance');
    touch('touchmove', 190);
    if (Math.abs(parseFloat(indicator?.style.height || '0') - 64.8) > 0.1 || !indicator.classList.contains('ready')) throw new Error('pull threshold did not enter the ready state with resistance');
    touch('touchend', 190);
  });
  await expect.poll(() => historyRequests).toBe(disconnectedPullCount + 1);
  await page.locator('#chatbtn').click();
  await expect(page.locator('#chatbtn')).toHaveClass(/live-connected/);
  await expect(page.locator('#chatView')).toHaveClass(/open/);
  await page.locator('#chatbtn').click();
  await expect(page.locator('#chatbtn')).toHaveClass(/live-disconnected/);
  await expect(page.locator('#chatMessages .chat-deleted')).toHaveCount(1);

  const webhookMessage = page.locator('#chatMessages .chat-message').filter({ hasText: 'Editable webhook message' });
  await webhookMessage.click({ button: 'right' });
  await expect(page.locator('#mSheet')).toHaveClass(/open/);
  await expect(page.locator('#sheetlist')).toContainText('Edit Message');
  await expect(page.locator('#sheetlist')).toContainText('Delete Message');
  await page.locator('#sheetlist').getByText('Edit Message').click();
  const chatEditor = page.locator('#chatMessages .chat-inline-edit');
  await expect(chatEditor).toBeVisible();
  await chatEditor.fill('Edited from chat context menu');
  await page.locator('#chatMessages .chat-inline-actions').getByText('Save').click();
  await expect(page.locator('#chatMessages')).toContainText('Edited from chat context menu');
  const editableWebhookMessage = page.locator('#chatMessages .chat-message[data-message-id="823456789012345679"]');
  await editableWebhookMessage.click({ button: 'right' });
  await expect(page.locator('#sheetlist .chat-reply-sender-row')).toContainText('Reply as Bot');
  await expect(page.locator('#sheetlist .chat-reply-sender-row')).toContainText('Reply as Webhook');
  await expect(page.locator('#sheetlist .chat-reply-sender-option')).toHaveCount(2);
  await page.locator('#sheetlist').getByText('Reply as Bot', { exact: true }).click();
  await expect(page.locator('#chatReplyBar')).toBeVisible();
  await page.locator('#message').fill('Native reply test');
  await page.locator('#send').click();
  await expect.poll(() => replyRequests.length).toBe(1);
  expect(replyRequests[0]).toMatchObject({
    content: 'Native reply test',
    message_reference: { message_id: '823456789012345679', fail_if_not_exists: true }
  });
  await expect(page.locator('#chatReplyBar')).toBeHidden();
  await expect(page.locator('#chatMessages')).toContainText('Native reply test');
  await expect(page.locator('#chatMessages .chat-reply-reference')).toContainText('Edited from chat context menu');

  await page.locator('#setbtn').click();
  await page.locator('#chatQuickReplyDefault').selectOption('webhook');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('whsender_quick_reply_sender_v1'))).toBe('webhook');
  await page.locator('#mSettings [data-close]').click();
  await editableWebhookMessage.evaluate(el => {
    const touch = (type, x, y) => {
      const point = new Touch({ identifier: 9, target: el, clientX: x, clientY: y });
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [point], changedTouches: [point] }));
    };
    touch('touchstart', 220, 100);touch('touchmove', 120, 102);touch('touchend', 120, 102);
  });
  await expect(page.locator('#chatReplyLabel')).toContainText('Replying as Webhook');
  await page.locator('#message').fill('Webhook quote reply test');
  await page.locator('#send').click();
  await expect.poll(() => webhookReplyRequests.length).toBe(1);
  expect(webhookReplyRequests[0].content).toContain('> Edited from chat context menu');
  expect(webhookReplyRequests[0].content).toContain('Webhook quote reply test');
  expect(webhookReplyRequests[0]).toMatchObject({ allowed_mentions: { parse: [] } });
  expect(webhookReplyRequests[0]).not.toHaveProperty('message_reference');
  await expect(page.locator('#chatReplyBar')).toBeHidden();

  await page.locator('#setbtn').click();
  await page.locator('#chatQuickReplyDefault').selectOption('bot');
  await page.locator('#mSettings [data-close]').click();
  const keyboardReplyTarget = page.locator('#chatMessages .chat-message[data-message-id="823456789012345679"]');
  await keyboardReplyTarget.focus();
  await keyboardReplyTarget.press('r');
  await expect(page.locator('#chatReplyLabel')).toContainText('Replying as Bot');
  await page.locator('#message').fill('Keyboard native reply test');
  await page.locator('#send').click();
  await expect.poll(() => replyRequests.length).toBe(2);
  expect(replyRequests[1]).toMatchObject({
    content: 'Keyboard native reply test',
    message_reference: { message_id: '823456789012345679', fail_if_not_exists: true }
  });
  await expect(page.locator('#chatReplyBar')).toBeHidden();

  await editableWebhookMessage.click({ button: 'right' });
  await page.locator('#sheetlist').getByText('Delete Message').click();
  await expect(page.locator('#mDelete')).toHaveClass(/open/);
  await page.locator('#delgo').click();
  await expect(page.locator('#chatMessages .chat-deleted')).toHaveCount(2);
});