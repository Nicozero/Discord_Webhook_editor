import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('composer add menu opens and closes', async ({ page }) => {
  await page.locator('#plus').click();
  await expect(page.locator('#plusmenu')).toHaveClass(/open/);
  await expect(page.locator('#plusbackdrop')).toHaveClass(/open/);
  await expect(page.locator('#plusclose')).toHaveCount(0);
  await expect(page.locator('#plusmenu .plushead strong')).toHaveText('Add to message');
  await page.locator('#plusbackdrop').click({ position: { x: 10, y: 10 } });
  await expect(page.locator('#plusmenu')).not.toHaveClass(/open/);
});

test('embed editor controls add and remove fields', async ({ page }) => {
  await page.locator('#plus').click();
  await page.locator('#membed').click();
  await expect(page.locator('#embpanel')).toBeVisible();
  const fields = page.locator('#fields .frow');
  const initialCount = await fields.count();
  await page.locator('#addfield').click();
  await expect(fields).toHaveCount(initialCount + 1);
  await page.locator('#fields .frow button[title="Remove field"]').last().click();
  await expect(fields).toHaveCount(initialCount);
});

test('link button editor adds and removes rows', async ({ page }) => {
  await page.locator('#plus').click();
  await page.locator('#mbtns').click();
  await expect(page.locator('#btnpanel')).toBeVisible();
  await expect(page.locator('#btnrows .brow')).toHaveCount(1);
  await page.locator('#addbtn').click();
  await expect(page.locator('#btnrows .brow')).toHaveCount(2);
  await page.locator('#btnrows .brow button[title="Remove button"]').last().click();
  await expect(page.locator('#btnrows .brow')).toHaveCount(1);
});

test('poll editor adds and removes answers without going below two', async ({ page }) => {
  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await expect(page.locator('#pollpanel')).toBeVisible();
  await expect(page.locator('#p_ans .arow')).toHaveCount(2);
  await page.locator('#addans').click();
  await expect(page.locator('#p_ans .arow')).toHaveCount(3);
  await page.locator('#p_ans .arow button[title="Remove answer"]').last().click();
  await expect(page.locator('#p_ans .arow')).toHaveCount(2);
});

test('send options toggles remain interactive', async ({ page }) => {
  await page.locator('#plus').click();
  await page.locator('#mopts').click();
  await expect(page.locator('#optpanel')).toBeVisible();
  await page.locator('#o_silent').check();
  await expect(page.locator('#o_silent')).toBeChecked();
  await page.locator('#o_noemb').check();
  await expect(page.locator('#o_noemb')).toBeChecked();
});

test('emoji picker opens and search field accepts input', async ({ page }) => {
  await page.locator('#emojibtn').click();
  await expect(page.locator('#picker')).toHaveClass(/open/);
  await page.locator('#search').fill('smile');
  await expect(page.locator('#search')).toHaveValue('smile');
});

test('formatting controls appear for a selected message range and apply markdown', async ({ page }) => {
  const message = page.locator('#message');
  await message.fill('format me');
  await page.evaluate(() => {
    const node = document.querySelector('#message').firstChild;
    const range = document.createRange();
    range.setStart(node, 0);
    range.setEnd(node, 6);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await expect(page.locator('#formattools')).toBeVisible();
  await page.locator('#formattools [data-md="**"]').click();
  await expect(message).toContainText('**format**');
});

test('mobile poll answer emoji picker is visible and inserts into the selected answer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  const slot = page.locator('#p_ans .eslotbtn').first();
  await slot.click();
  await expect(page.locator('#picker')).toHaveClass(/open/);
  await expect(page.locator('#picker')).toBeVisible();
  const emoji = page.locator('#grid .eg > *').first();
  await expect(emoji).toBeVisible();
  await emoji.click();
  await expect(page.locator('#picker')).not.toHaveClass(/open/);
  await expect(slot.locator('span, img')).toHaveCount(1);
});

test('mobile link button emoji picker is visible and inserts into the selected button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('#plus').click();
  await page.locator('#mbtns').click();
  const slot = page.locator('#btnrows .eslotbtn').first();
  await slot.click();
  await expect(page.locator('#picker')).toHaveClass(/open/);
  await expect(page.locator('#picker')).toBeVisible();
  const emoji = page.locator('#grid .eg > *').first();
  await expect(emoji).toBeVisible();
  await emoji.click();
  await expect(page.locator('#picker')).not.toHaveClass(/open/);
  await expect(slot.locator('span, img')).toHaveCount(1);
});

test('mobile viewport keeps composer and plus menu usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.locator('#bar')).toBeVisible();
  await page.locator('#plus').click();
  await expect(page.locator('#plusmenu')).toHaveClass(/open/);
  await expect(page.locator('#mfile')).toBeVisible();
});


test('attachment chip × removes the active feature on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#plus').click();
  await page.locator('#mbtns').click();
  const chip = page.locator('#chips .chip2').filter({ has: page.locator('button[title="Remove Buttons"]') });
  await expect(chip).toBeVisible();
  await chip.locator('button[title="Remove Buttons"]').click();
  await expect(page.locator('#chips .chip2 button[title="Remove Buttons"]')).toHaveCount(0);
  await expect(page.locator('#btnpanel')).not.toBeVisible();
});

test('mobile editor remove control removes the active poll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await expect(page.locator('#mobileEditor')).toHaveClass(/open/);
  await expect(page.locator('#rmpoll')).toBeVisible();
  await page.locator('#rmpoll').click();
  await expect(page.locator('#chips .chip2')).toHaveCount(0);
  await expect(page.locator('#mobileEditor')).not.toHaveClass(/open/);
});


test('mobile editor Cancel discards a newly opened feature', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await expect(page.locator('#mobileEditor')).toHaveClass(/open/);
  await expect(page.locator('#chips .chip2')).toHaveCount(1);
  await page.locator('#mobileEditorBack').click();
  await expect(page.locator('#mobileEditor')).not.toHaveClass(/open/);
  await expect(page.locator('#chips .chip2')).toHaveCount(0);
});

test('mobile editor Cancel restores edits to an already active feature', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await page.locator('#p_q').fill('Keep this question');
  await page.locator('#mobileEditorDone').click();
  await expect(page.locator('#chips .chip2')).toHaveCount(1);

  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await page.locator('#p_q').fill('Discard this edit');
  await page.locator('#mobileEditorBack').click();

  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await expect(page.locator('#p_q')).toHaveValue('Keep this question');
  await page.locator('#mobileEditorDone').click();
});


test('attachment menu keeps icons and descriptions after opening an editor', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#plus').click();
  const item = page.locator('#plusmenu #mbtns');
  await expect(item.locator('.plusico')).toBeVisible();
  await expect(item.locator('small')).toHaveText('Add link buttons to your message');

  await item.click();
  await page.locator('#plus').click();

  await expect(item.locator('.plusico')).toBeVisible();
  await expect(item.locator('b')).toHaveText('Hide buttons');
  await expect(item.locator('small')).toHaveText('Add link buttons to your message');
});

test('animated emoji playback toggle refreshes picker emoji sources', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('whsender2', JSON.stringify({
      anim: true,
      emojiCache: [{
        gid: 'test-guild',
        name: 'Playback Test Server',
        emojis: [{ id: '123456789012345678', name: 'wave', animated: true }],
        stickers: []
      }]
    }));
  });
  await page.reload();
  await page.locator('#emojibtn').click();
  const animated = page.locator('#grid .eg img.anim').first();
  await expect.poll(() => animated.getAttribute('data-src')).toContain('.gif?');

  await page.evaluate(() => {
    const toggle = document.querySelector('#animtoggle');
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(() => page.locator('#grid .eg img.anim').first().getAttribute('data-src')).toContain('.webp?');
});

test('server navigation remains available when emoji search has no matches', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('whsender2', JSON.stringify({
      emojiCache: [{
        gid: 'test-guild',
        name: 'Search Test Server',
        emojis: [{ id: '123456789012345678', name: 'wave', animated: false }],
        stickers: []
      }]
    }));
  });
  await page.reload();
  await page.locator('#emojibtn').click();
  await expect(page.locator('#prail button[title="Search Test Server"]')).toBeVisible();
  await page.locator('#search').fill('no-such-emoji');
  await expect(page.locator('#prail button[title="Search Test Server"]')).toBeVisible();
  await expect(page.locator('#grid')).toContainText('No matching emoji in this server.');
});

test('mobile emoji picker keeps the same height from composer and editor entry points', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('#emojibtn').click();
  const picker = page.locator('#picker');
  await expect(picker).toBeVisible();
  const composerHeight = await picker.evaluate(node => Math.round(node.getBoundingClientRect().height));

  await page.locator('#mainpane > header').click();
  await expect(picker).not.toHaveClass(/open/);
  await page.locator('#plus').click();
  await page.locator('#mpoll').click();
  await page.locator('#p_ans .eslotbtn').first().click();
  await expect(picker).toBeVisible();
  const editorHeight = await picker.evaluate(node => Math.round(node.getBoundingClientRect().height));
  expect(editorHeight).toBe(composerHeight);
});



test('user-token connection loads servers without persisting the token', async ({ page }) => {
  const authHeaders = [];
  await page.route('https://discord.com/api/v10/users/@me', async route => {
    authHeaders.push(route.request().headers().authorization);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: '42', username: 'TestUser' })
    });
  });
  await page.route('https://discord.com/api/v10/users/@me/guilds', async route => {
    authHeaders.push(route.request().headers().authorization);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([{ id: '123456789012345678', name: 'Test Server', icon: null }])
    });
  });

  await page.locator('#setbtn').click();
  await page.locator('#tokbtn').click();
  await page.locator('#toktype').selectOption('user');
  await page.locator('#tok').fill('test-user-token');
  await page.locator('#tokgo').click();

  await expect(page.locator('#tokstat')).toContainText('Signed in as TestUser');
  await expect(page.locator('#srvlist .srow')).toHaveCount(1);
  await expect(page.locator('#tok')).toHaveValue('');
  expect(authHeaders).toEqual(['test-user-token', 'test-user-token']);
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  expect(stored).not.toContain('test-user-token');
});




test('guild metadata loads from Gateway first and uses REST only for missing guilds', async ({ page }) => {
  const restGuildPaths = [];
  await page.addInitScript(() => {
    class MockGateway {
      constructor() {
        this.readyState = 1;
        setTimeout(() => this.onmessage?.({data: JSON.stringify({op:10,d:{heartbeat_interval:45000}})}), 0);
      }
      send(raw) {
        const packet = JSON.parse(raw);
        if (packet.op !== 2) return;
        setTimeout(() => this.onmessage?.({data: JSON.stringify({
          op: 0,
          t: 'READY',
          d: {guilds: [{
            id: '111111111111111111',
            name: 'Gateway Server',
            icon: null,
            emojis: [{id:'333333333333333333',name:'gateway_wave',animated:false}],
            channels: [{id:'444444444444444444',name:'gateway-channel'}],
            stickers: []
          }]}
        })}), 0);
      }
      close() {
        this.readyState = 3;
        this.onclose?.({code:1000});
      }
    }
    window.WebSocket = MockGateway;
  });
  await page.route('https://discord.com/api/v10/users/@me', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:'99',username:'GatewayBot',bot:true})});
  });
  await page.route('https://discord.com/api/v10/users/@me/guilds', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([
      {id:'111111111111111111',name:'Gateway Server',icon:null},
      {id:'222222222222222222',name:'REST Fallback Server',icon:null}
    ])});
  });
  await page.route('https://discord.com/api/v10/guilds/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/v10','');
    restGuildPaths.push(path);
    if (path === '/guilds/222222222222222222/channels') {
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:'555555555555555555',name:'fallback-channel'}])});
    }
    if (path === '/guilds/222222222222222222/emojis') {
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:'666666666666666666',name:'rest_wave',animated:false}])});
    }
    if (path === '/guilds/222222222222222222/stickers') {
      return route.fulfill({status:200,contentType:'application/json',body:'[]'});
    }
    return route.fulfill({status:404,contentType:'application/json',body:JSON.stringify({message:'Unexpected REST request'})});
  });

  await page.reload();
  await page.locator('#setbtn').click();
  await page.locator('#tokbtn').click();
  await page.locator('#toktype').selectOption('bot');
  await page.locator('#tok').fill('test-bot-token');
  await page.locator('#tokgo').click();
  await expect(page.locator('#srvlist .srow')).toHaveCount(2);
  await page.locator('#srvlist .srow input').first().check({force:true});
  await page.locator('#srvlist .srow input').nth(1).check({force:true});
  await page.locator('#tokload').click();

  await expect(page.locator('#tokstat')).toContainText('Loaded 2 emoji');
  await expect(page.locator('#tokstat')).toContainText('from 2 of 2 selected servers');
  await expect(page.locator('#tokstat')).toContainText('REST fallback was needed for 1 server');
  expect(restGuildPaths).toEqual([
    '/guilds/222222222222222222/channels',
    '/guilds/222222222222222222/emojis',
    '/guilds/222222222222222222/stickers'
  ]);
});

test('remembered bot token is validated and reconnects on page reload', async ({ page }) => {
  const requests = [];
  await page.route('https://discord.com/api/v10/users/@me', async route => {
    requests.push(route.request().headers().authorization);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:'99',username:'RestoredBot',bot:true})});
  });
  await page.route('https://discord.com/api/v10/users/@me/guilds', async route => {
    requests.push(route.request().headers().authorization);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:'123456789012345678',name:'Restore Server',icon:null}])});
  });
  await page.evaluate(() => localStorage.setItem('whsender_bot_token_remembered','test-bot-token'));
  await page.reload();
  await expect(page.locator('#tokstat')).toContainText('Signed in as RestoredBot');
  await expect(page.locator('#srvlist .srow')).toHaveCount(1);
  await expect(page.locator('#upsub')).toContainText('Bot connected');
  expect(requests).toEqual(['Bot test-bot-token','Bot test-bot-token']);
  expect(await page.evaluate(() => localStorage.getItem('whsender_bot_token_remembered'))).toBe('test-bot-token');
});

test('rejected remembered bot token is cleared instead of treated as connected', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('whsender_bot_token_remembered','expired-bot-token'));
  await page.route('https://discord.com/api/v10/users/@me', async route => {
    await route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({message:'401: Unauthorized',code:0})});
  });
  await page.reload();
  await expect(page.locator('#tokstat')).toContainText('Saved token was rejected and has been removed');
  expect(await page.evaluate(() => localStorage.getItem('whsender_bot_token_remembered'))).toBeNull();
  await expect(page.locator('#upsub')).not.toContainText('Bot connected');
});

test('general log shows expandable Discord error diagnostics', async ({ page }) => {
  await page.locator('#logbtn').click();
  const panel = page.locator('#activityPanel');
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute('aria-label', 'General log');
  await expect(panel.locator('.activity-head')).toContainText('General log');
  await page.evaluate(() => addActivity('Discord API request failed', 'Discord denied this request (HTTP 403).', 'bad', {
    endpoint: '/gateway/bot',
    method: 'GET',
    httpStatus: 403,
    discordCode: 50001,
    discordMessage: 'Missing Access'
  }));
  const entry = panel.locator('.activity-item').first();
  await expect(entry).toContainText('Discord API request failed');
  await entry.locator('summary').click();
  await expect(entry.locator('pre')).toContainText('50001');
  await expect(entry.locator('pre')).toContainText('Missing Access');
});


test('a bot token rejected after login clears the remembered token and active session', async ({ page }) => {
  await page.route('https://discord.com/api/v10/users/@me', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:'99',username:'RestoredBot',bot:true})});
  });
  await page.route('https://discord.com/api/v10/users/@me/guilds', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{id:'123456789012345678',name:'Restore Server',icon:null}])});
  });
  await page.route('https://discord.com/api/v10/channels/123456789012345678/messages?limit=50', async route => {
    await route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({message:'401: Unauthorized',code:0})});
  });
  await page.evaluate(() => localStorage.setItem('whsender_bot_token_remembered','test-bot-token'));
  await page.reload();
  await expect(page.locator('#tokstat')).toContainText('Signed in as RestoredBot');
  await page.locator('#setbtn').click();
  await page.locator('#tokbtn').click();
  await page.getByRole('button', {name:'Open chat history'}).click();
  await page.locator('#proto-chat input[type="text"]').fill('123456789012345678');
  await page.getByRole('button', {name:'Load recent messages'}).click();
  await expect(page.locator('#tokstat')).toContainText('remembered token was cleared');
  expect(await page.evaluate(() => localStorage.getItem('whsender_bot_token_remembered'))).toBeNull();
  await expect(page.locator('#upsub')).toContainText('Webhook mode');
});

test('General log captures raw HTTP error diagnostics without logging authorization', async ({ page }) => {
  await page.route('https://discord.com/api/v10/channels/123456789012345678/messages?limit=50', async route => {
    await route.fulfill({
      status: 403,
      contentType: 'text/html; charset=utf-8',
      headers: {'cf-ray':'abc123-test','server':'cloudflare','access-control-expose-headers':'cf-ray, server'},
      body: '<html><title>Access denied</title><body>Request blocked by edge policy</body></html>'
    });
  });
  await page.evaluate(async () => {
    try { await api('/channels/123456789012345678/messages?limit=50','Bot test-secret-token',{operation:'Load recent channel history'}); } catch(e) {}
  });
  await page.locator('#logbtn').click();
  const entry=page.locator('.activity-item').first();
  await expect(entry).toContainText('Load recent channel history failed');
  await entry.locator('summary').click();
  const details=entry.locator('pre');
  await expect(details).toContainText('"httpStatus":403');
  await expect(details).toContainText('"responseKind":"html"');
  await expect(details).toContainText('"cfRay":"abc123-test"');
  await expect(details).toContainText('Request blocked by edge policy');
  await expect(details).not.toContainText('test-secret-token');
});

test('empty channel history does not blame Message Content intent', async ({ page }) => {
  await page.route('https://discord.com/api/v10/channels/123456789012345678/messages?limit=50', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:'[]'});
  });
  await page.evaluate(() => { auth='Bot test-token'; rawTok='test-token'; });
  await page.locator('#setbtn').click();
  await page.locator('#tokbtn').click();
  await page.getByRole('button',{name:'Open chat history'}).click();
  await page.locator('#proto-chat input[type="text"]').fill('123456789012345678');
  await page.getByRole('button',{name:'Load recent messages'}).click();
  await expect(page.locator('#proto-chat .proto-status').last()).toContainText('Read Message History');
  await expect(page.locator('#proto-chat .proto-status').last()).toContainText('does not make this message list empty');
});

test('General log records rate-limit headers and successful retry', async ({ page }) => {
  let attempts=0;
  await page.route('https://discord.com/api/v10/channels/123456789012345678/messages?limit=50', async route => {
    attempts++;
    if(attempts===1){
      await route.fulfill({status:429,contentType:'application/json',headers:{'retry-after':'0.01','x-ratelimit-scope':'user'},body:JSON.stringify({message:'You are being rate limited.',retry_after:0.01,global:false})});
    }else await route.fulfill({status:200,contentType:'application/json',body:'[]'});
  });
  await page.evaluate(async () => { await api('/channels/123456789012345678/messages?limit=50','Bot test-token',{operation:'Rate-limit test'}); });
  expect(attempts).toBe(2);
  await page.locator('#logbtn').click();
  const entry=page.locator('.activity-item').filter({hasText:'Rate-limit test rate limited; retrying'}).first();
  await expect(entry).toBeVisible();
  await entry.locator('summary').click();
  await expect(entry.locator('pre')).toContainText('"retryAfterSeconds":0.01');
  await expect(page.locator('.activity-item').filter({hasText:'Rate-limit test succeeded after rate-limit retry'})).toBeVisible();
});

test('General log redacts webhook tokens from REST endpoint paths', async ({ page }) => {
  const webhookUrl='https://discord.com/api/webhooks/123456789012345678/fake-secret-webhook-token';
  await page.route(webhookUrl, async route => {
    await route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({message:'Missing Permissions',code:50013})});
  });
  await page.evaluate(async url => {
    try { await restJson('PATCH',url,{name:'Test'},null,true); } catch(e) {}
  },webhookUrl);
  await page.locator('#logbtn').click();
  const entry=page.locator('.activity-item').first();
  await entry.locator('summary').click();
  const details=entry.locator('pre');
  await expect(details).toContainText('/api/webhooks/123456789012345678/[redacted]');
  await expect(details).not.toContainText('fake-secret-webhook-token');
});