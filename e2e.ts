// drives the real app and the mcp server against a throwaway notes folder
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const exe = process.argv[2] ?? 'src-tauri/target/debug/noted.exe';
const folder = mkdtempSync(join(tmpdir(), 'noted-test-'));
const port = 9333;
const env = {
  ...process.env,
  NOTED_DIR: join(folder, 'notes'),
  NOTED_REPORT_DIR: join(folder, 'reports'),
  WEBVIEW2_USER_DATA_FOLDER: join(folder, 'webview'),
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
};

// start with a remembered window size, and put the real one back afterwards
const sizes = join(process.env.APPDATA!, 'de.heliumlabs.noted', '.window-state.json');
const realSizes = existsSync(sizes) ? readFileSync(sizes) : null;
const place = {
  x: 0,
  y: 0,
  prev_x: 0,
  prev_y: 0,
  maximized: false,
  visible: true,
  decorated: false,
  fullscreen: false,
};
mkdirSync(join(sizes, '..'), { recursive: true });
writeFileSync(sizes, JSON.stringify({ main: { width: 1700, height: 1000, ...place } }));

const app = Bun.spawn([exe], { env, stdout: 'inherit', stderr: 'inherit' });
let second: typeof app | undefined;
const mcp = Bun.spawn([exe, 'mcp'], { env, stdin: 'pipe', stdout: 'pipe', stderr: 'inherit' });

let failed = 0;
function check(name: string, passed: boolean, detail: unknown = '') {
  console.log(passed ? 'ok  ' : 'FAIL', name, passed ? '' : detail);
  if (!passed) failed++;
}

async function until<T>(find: () => Promise<T | null | undefined | false>, what: string): Promise<T> {
  const end = Date.now() + 15_000;
  while (Date.now() < end) {
    const found = await find().catch(() => null);
    if (found) return found;
    await Bun.sleep(100);
  }
  throw new Error(`Timed out: ${what}`);
}

async function connect(page: { webSocketDebuggerUrl: string }) {
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  const waiting = new Map<number, (reply: any) => void>();
  let next = 0;
  socket.onmessage = ({ data }) => {
    const reply = JSON.parse(String(data));
    waiting.get(reply.id)?.(reply);
  };
  return async (expression: string) => {
    const id = ++next;
    const reply = await new Promise<any>((done) => {
      waiting.set(id, done);
      socket.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
    });
    if (reply.result.exceptionDetails) throw new Error(JSON.stringify(reply.result.exceptionDetails));
    return reply.result.result.value;
  };
}

const reader = mcp.stdout.getReader();
let buffer = '';
let calls = 0;
async function ask(method: string, params: object = {}) {
  mcp.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: ++calls, method, params })}\n`);
  mcp.stdin.flush();
  while (!buffer.includes('\n')) buffer += new TextDecoder().decode((await reader.read()).value);
  const line = buffer.slice(0, buffer.indexOf('\n'));
  buffer = buffer.slice(line.length + 1);
  return JSON.parse(line).result;
}
const tool = async (name: string, args: object = {}) =>
  (await ask('tools/call', { name, arguments: args })).content[0].text as string;

try {
  const pages = await until(async () => {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return list.filter((page: any) => page.type === 'page').length >= 2 && list;
  }, 'both windows');

  let main: Awaited<ReturnType<typeof connect>> | undefined;
  let capture: Awaited<ReturnType<typeof connect>> | undefined;
  for (const page of pages) {
    const run = await connect(page);
    await until(() => run(`!!document.querySelector('main')`), 'the interface');
    if (await run(`!!document.querySelector('[aria-label="Quick note"]')`)) capture = run;
    else main = run;
  }
  if (!main || !capture) throw new Error('A window is missing');
  const run = main;
  const call = (name: string, args: object = {}) =>
    run(`window.__TAURI_INTERNALS__.invoke('${name}', ${JSON.stringify(args)})`);
  const shows = (selector: string, text: string) =>
    until(
      () =>
        run(
          `[...document.querySelectorAll('${selector}')].some((el) => el.textContent.includes(${JSON.stringify(text)}))`,
        ),
      text,
    );

  const row = '[aria-label="Notes"] [role=listitem]';
  const openRow = (text: string) =>
    run(
      `[...document.querySelectorAll('${row} button')].find((el) => el.textContent.includes(${JSON.stringify(text)})).click()`,
    );
  const type = (label: string, text: string) =>
    run(`(() => {
      const area = document.querySelector('textarea[aria-label="${label}"]');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, ${JSON.stringify(text)});
      area.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);

  const press = (key: string, shiftKey = false) =>
    run(
      `window.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', ctrlKey: true, shiftKey: ${shiftKey}, bubbles: true }))`,
    );
  const click = (selector: string) => run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const clickText = (selector: string, text: string) =>
    run(
      `[...document.querySelectorAll('${selector}')].find((el) => el.textContent.trim() === ${JSON.stringify(text)}).click()`,
    );
  const choose = async (words: string) => {
    await press('k');
    await until(() => run(`!!document.querySelector('[role=dialog] input[type=search]')`), 'the palette');
    await run(`(() => {
      const input = document.querySelector('[role=dialog] input[type=search]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(words)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await until(
      () =>
        run(`document.querySelector('[role=dialog] [role=menuitem]')?.textContent.includes(${JSON.stringify(words)})`),
      words,
    );
    await run(`document.querySelector('[role=dialog] [role=menuitem]').click()`);
  };

  check('starts empty', await run(`document.body.textContent.includes('Welcome to Noted')`));

  const width = await run(`Math.round(innerWidth * devicePixelRatio)`);
  check('the window size is remembered', Math.abs(width - 1700) < 4, width);

  const project = await call('create_project', { name: 'Test Target' });
  await shows('h1', 'Test Target');
  check('a new project appears by itself', true);

  const saved = await call('save_note', {
    note: { project: project.id, body: 'Invite check password=hunter2', kind: 'note', status: 'dead-end' },
  });
  await shows(row, 'Invite check');
  check('a new note appears by itself', true);

  const notesFolder = join(env.NOTED_DIR, project.id);
  writeFileSync(join(notesFolder, 'outside.md'), '# From another editor');
  await shows(row, 'outside');
  check('files from other editors show up live', true);

  await ask('initialize', { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code' } });
  check('private projects are hidden from ais', !(await tool('list_projects')).includes('Test Target'));

  const giveAccess = async (access: string, listed: string) => {
    await choose('Where was I?');
    const list = `[...document.querySelectorAll('main button')].find((el) =>
      (el.getAttribute('aria-label') ?? el.parentElement.getAttribute('aria-label'))?.includes('AI access'))`;
    await until(() => run(`!!${list}`), 'the access list');
    await run(`${list}.click()`);
    await until(() => run(`!!document.querySelector('[role=option]')`), 'the access levels');
    await clickText('[role=option]', access);
    await until(async () => (await tool('list_projects')).includes(listed), access);
  };
  await giveAccess('Read and suggest', 'read only');
  check('sharing works from the interface', true);

  const text = await tool('read_note', { project: project.id, note: saved.id });
  check('ais see masked text', text.includes('Invite check') && !text.includes('hunter2'), text);

  await tool('add_note', {
    project: project.id,
    title: 'Look at the feed',
    body: 'Because of the invite',
    status: 'next',
  });
  await shows(row, 'Look at the feed');
  await openRow('Look at the feed');
  await shows('main', 'Claude suggested this note');
  check('suggestions appear live', true);

  await run(`[...document.querySelectorAll('main button')].find((el) => el.textContent === 'Keep').click()`);
  await until(async () => !(await run(`document.body.textContent.includes('Claude suggested this note')`)), 'keeping');
  check('kept suggestions join the notes', true);

  const onDisk = () => readFileSync(join(notesFolder, `${saved.id}.md`), 'utf8').replaceAll('\r', '');
  const line = 'Invite check password=[MASKED_SECRET_1]';
  const edit = { project: project.id, note: saved.id, old_text: line, new_text: `${line}\nchecked again` };
  await tool('edit_note', edit);
  check('ais cannot edit without permission', !onDisk().includes('checked again'));
  await giveAccess('Read and edit', 'you can edit');
  const edited = await tool('edit_note', edit);
  check(
    'an edit by an ai keeps the hidden value',
    onDisk().includes('password=hunter2\nchecked again') && !onDisk().includes('MASKED'),
    edited,
  );
  await openRow('Invite check');
  await shows('main', 'Claude changed this note');
  const showEdits = async () => {
    await press(',');
    await until(() => run(`!!document.querySelector('[role=dialog] nav')`), 'the settings');
    await clickText('[role=dialog] nav button', 'AI');
    await until(() => run(`!!document.querySelector('input[aria-label="Show AI edits"]')`), 'the ai settings');
    await click('input[aria-label="Show AI edits"]');
    await click('[role=dialog] [aria-label="Close"]');
    await until(async () => !(await run(`!!document.querySelector('[role=dialog]')`)), 'closing the settings');
  };
  await showEdits();
  const traces = await run(`/Claude changed|From Claude|To review/.test(document.body.textContent)
    || !!document.querySelector('[title$="to review"]')`);
  await showEdits();
  await shows('main', 'Claude changed this note');
  check('ai edits can be hidden and shown again', !traces);
  await clickText('main button', 'See changes');
  await shows('[role=dialog] pre', '+ checked again');
  await clickText('[role=dialog] button', 'Undo changes');
  await until(async () => !onDisk().includes('checked again') && onDisk().includes('hunter2'), 'undoing');
  await until(async () => !(await run(`document.body.textContent.includes('Claude changed this note')`)), 'the note');
  check('changes by an ai can be seen and undone', readdirSync(join(env.NOTED_DIR, '.trash', project.id)).length === 1);

  const files = () => readdirSync(notesFolder).filter((name) => name.endsWith('.md'));
  const before = files().length;
  await run(`document.querySelector('[aria-label="New note"]').click()`);
  await until(() => run(`!!document.querySelector('textarea[aria-label="Note text"]')`), 'the editor');
  await type('Note text', 'Typed here');
  await shows(row, 'Typed here');
  await type('Note text', 'Typed here\nand saved again');
  await until(
    async () => files().some((name) => readFileSync(join(notesFolder, name), 'utf8').includes('and saved again')),
    'autosave',
  );
  check('a new note saves itself once', files().length === before + 1);

  await openRow('outside');
  const has = (text: string) => async () =>
    files().some((name) => readFileSync(join(notesFolder, name), 'utf8').replaceAll('\r', '').includes(text));
  await until(has('---\n\nand saved again'), 'the title');
  check('the first line becomes the title', await has('title: "Typed here"')());

  const conflict = await call('save_note', { note: { ...saved, rev: 'old' } }).catch(String);
  check('stale edits are refused', String(conflict).includes('conflict'), conflict);

  const handoff = await call('preview_handoff', { project: project.id, ids: [saved.id] });
  check('the preview is masked', handoff.masked === 1 && !handoff.text.includes('hunter2'), handoff);

  const inTrash = () => readdirSync(join(env.NOTED_DIR, '.trash', project.id)).length;
  const trashBefore = inTrash();
  const trashed = await call('trash_note', { project: project.id, id: saved.id });
  await until(
    () => run(`![...document.querySelectorAll('${row}')].some((el) => el.textContent.startsWith('Invite check'))`),
    'removal',
  );
  check('the trash keeps the file', inTrash() === trashBefore + 1);

  await call('restore', { key: trashed });
  await shows(row, 'Invite check');
  check('a note comes back from the trash', inTrash() === trashBefore);

  const file = readdirSync(notesFolder).find((name) => name.includes('look-at-the-feed'));
  const raw = file ? readFileSync(join(notesFolder, file), 'utf8') : '';
  check('notes are plain markdown', raw.startsWith('---\ntitle: "Look at the feed"') && !raw.includes('pending'), raw);

  const outside = () => readFileSync(join(notesFolder, 'outside.md'), 'utf8').replaceAll('\r', '');
  await openRow('outside');
  await choose('Mark as worked');
  await until(
    async () => /status: "?worked/.test(readFileSync(join(notesFolder, 'outside.md'), 'utf8')),
    'the new status',
  );
  check('the command palette changes the open note', true);

  await click('main [aria-label="Pin to the top"]');
  await until(async () => /pinned: true/.test(outside()), 'the pin');
  await shows('[aria-label="Notes"]', 'Pinned');
  check('notes can be pinned', true);

  const chip = async (from: string, to: string) => {
    await clickText('main button', from);
    await until(() => run(`!!document.querySelector('[role=option]')`), `the list of ${from}`);
    await clickText('[role=option]', to);
  };
  const button = (selector: string, text: string) =>
    run(`[...document.querySelectorAll('${selector}')].some((el) => el.textContent.includes('${text}'))`);
  const research = () => run(`JSON.parse(localStorage.getItem('settings') ?? '{}').research`);
  const switchResearch = async (on: boolean) => {
    await press(',');
    await until(() => run(`!!document.querySelector('input[aria-label="Security research"]')`), 'the settings');
    await click('input[aria-label="Security research"]');
    await until(async () => (await research()) === on, 'the research setting');
    await click('[role=dialog] [aria-label="Close"]');
    await until(async () => !(await run(`!!document.querySelector('[role=dialog]')`)), 'closing the settings');
  };
  const extras = async () => [
    await button('main button', 'Vulnerability'),
    await button('[aria-label="Projects"] button', 'Findings'),
    await run(`!!document.querySelector('[aria-label="New note from a template"]')`),
  ];
  const atFirst = [await research(), ...(await extras())];
  await switchResearch(true);
  await shows('main button', 'Vulnerability');
  const after = await extras();
  check(
    'security research is off at first and can be turned on',
    atFirst.every((on: unknown) => on === false) && after.every((on: unknown) => on === true),
    { atFirst, after },
  );
  await chip('Vulnerability', 'IDOR');
  await until(async () => outside().includes('weakness: "IDOR"'), 'the type');
  await shows('main button', 'Not reported');
  await until(async () => !(await run(`!!document.querySelector('[role=option]')`)), 'closing the list');
  await chip('Not reported', 'Reported');
  await until(async () => outside().includes('report: reported'), 'the report');
  await shows(row, 'IDOR, reported');
  const listed = await tool('list_notes', { project: project.id });
  check('findings have a type and a report state', listed.includes('vulnerability: IDOR, report: reported'), listed);

  await chip('Severity', 'High');
  await until(async () => outside().includes('severity: high'), 'the severity');
  await until(async () => !(await run(`!!document.querySelector('[role=option]')`)), 'closing the list');
  const days = /reported: (\S+)\nremind: (\S+)/.exec(outside());
  await run(`[...document.querySelectorAll('main button')].find((el) => el.textContent.startsWith('Sent ')).click()`);
  const fill = (index: number, text: string) =>
    run(`(() => {
      const input = document.querySelectorAll('[role=dialog] form input[type=text]')[${index}];
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(text)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
  await until(
    () => run(`document.querySelectorAll('[role=dialog] form input[type=text]').length === 2`),
    'the details',
  );
  await fill(0, 'bugs.test/42');
  await fill(1, '500 EUR');
  await clickText('[role=dialog] button', 'Save');
  await until(async () => outside().includes('report_link: "https://bugs.test/42"'), 'the link');
  check(
    'a report keeps its link, days and bounty',
    !!days && days[1] < days[2] && outside().includes('bounty: "500 EUR"'),
    outside(),
  );

  await tool('update_note', { project: project.id, note: 'outside', remind: '2026-01-01' });
  await clickText('[aria-label="Projects"] button', 'Findings');
  await shows('main li', 'No answer yet');
  await shows('main li', '500 EUR');
  await chip('Any report', 'Not reported');
  await shows('main', 'No findings match');
  await clickText('main button', 'Show all');
  await shows('main li', 'IDOR');
  await run(`document.querySelector('main li button').click()`);
  await until(() => run(`document.querySelector('textarea[aria-label="Title"]')?.value === 'outside'`), 'the finding');
  check('all findings are in one list that can be filtered', true);
  const untouched = outside();
  await switchResearch(false);
  await until(async () => !(await extras()).some(Boolean), 'hiding the findings');
  const listedAnyway = await button(row, 'IDOR');
  await run(`localStorage.setItem('settings', '{}'); location.reload()`).catch(() => {});
  await until(async () => (await research()) === true, 'finding the findings');
  await shows(row, 'IDOR');
  check(
    'turning it off only hides findings, and existing ones turn it on',
    !listedAnyway && outside() === untouched,
    outside(),
  );
  await openRow('outside');
  await until(() => run(`document.querySelector('textarea[aria-label="Title"]')?.value === 'outside'`), 'the finding');
  await clickText('main button', 'See changes');
  await until(() => run(`!!document.querySelector('[role=dialog] pre')`), 'the changes');
  await clickText('[role=dialog] button', 'Keep');
  await until(async () => !(await run(`!!document.querySelector('[role=dialog]')`)), 'closing the changes');

  const linking = await call('save_note', {
    note: {
      project: project.id,
      title: 'Has a link',
      body: 'See [[invite CHECK password hunter2]].',
      kind: 'note',
      status: 'none',
    },
  });
  await shows(row, 'Has a link');
  await openRow('Has a link');
  await clickText('main .markdown a', 'Invite check password=hunter2');
  await shows('main section', 'Has a link');
  await clickText('main button', 'Edit');
  await run(`(() => {
    const title = document.querySelector('textarea[aria-label="Title"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(title, 'Invite check');
    title.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await clickText('main button', 'Done');
  await until(
    async () => readFileSync(join(notesFolder, `${linking.id}.md`), 'utf8').includes('See [[Invite check]].'),
    'the new title in the link',
  );
  check('notes link to each other, also after a new title', true);

  await openRow('Has a link');
  await until(() => run(`document.querySelector('textarea[aria-label="Title"]').value === 'Has a link'`), 'the note');
  await clickText('main button', 'Edit');
  await until(() => run(`document.activeElement?.getAttribute('aria-label') === 'Note text'`), 'the text field');
  await run(`(() => {
    const area = document.activeElement;
    area.setSelectionRange(area.value.length, area.value.length);
    document.execCommand('insertText', false, ' And [[outs');
  })()`);
  await shows('[role=listbox] [role=option]', 'outside');
  await run(`document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
  await until(async () => has('And [[outside]]')(), 'the picked link');
  check('typing [[ suggests notes', true);

  const burp = `<?xml version="1.0"?>
    <!DOCTYPE items [<!ELEMENT items (item*)>]>
    <items burpVersion="2026.1"><item><time>now</time><url><![CDATA[https://app.test/api/teams?id=7]]></url>
    <host ip="127.0.0.1">app.test</host><method><![CDATA[PUT]]></method><status>204</status>
    <request base64="true"><![CDATA[${btoa('PUT /api/teams?id=7 HTTP/2\r\nHost: app.test\r\n\r\n{"role":"owner"}')}]]></request>
    <response base64="true"><![CDATA[${btoa('HTTP/2 204 No Content\r\nServer: x\r\n\r\n')}]]></response>
    <comment>Try as viewer</comment></item></items>`;
  const importFile = (name: string, text: string) =>
    run(`(() => {
      const data = new DataTransfer();
      data.items.add(new File([${JSON.stringify(text)}], ${JSON.stringify(name)}));
      const input = document.querySelector('input[aria-label="File with requests"]');
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  await importFile('wrong.xml', '<a/>');
  await shows('body', 'This is not a HAR file');
  await importFile('burp.xml', burp);
  await until(() => run(`!!document.querySelector('[role=dialog] [aria-label="Requests"] input')`), 'the requests');
  await click('[role=dialog] [aria-label="Requests"] input');
  await shows('[role=dialog] button', 'Import 1 request');
  await clickText('[role=dialog] button', 'Import 1 request');
  await shows(row, 'PUT /api/teams');
  const imported = files()
    .map((name) => readFileSync(join(notesFolder, name), 'utf8').replaceAll('\r', ''))
    .find((text) => text.includes('title: "PUT /api/teams"'));
  check(
    'requests from burp become notes',
    !!imported?.includes(
      '```http\nPUT /api/teams?id=7 HTTP/2\nHost: app.test\n\n{"role":"owner"}\n```\n\nTry as viewer',
    ) && imported.includes('HTTP/2 204 No Content'),
    imported,
  );
  await openRow('outside');
  await until(() => run(`document.querySelector('textarea[aria-label="Title"]').value === 'outside'`), 'the note');

  await run(`document.querySelector('.markdown, main p').click()`);
  await click('main textarea[aria-label="Title"]');
  await Bun.sleep(200);
  const reading = await run(`document.querySelector('textarea[aria-label="Title"]').readOnly
    && !document.querySelector('textarea[aria-label="Note text"], main [aria-label^="Checklist"]')`);
  await clickText('main button', 'Edit');
  await until(() => run(`document.activeElement?.getAttribute('aria-label') === 'Note text'`), 'the text field');
  check('a note only opens for writing with the edit button', reading);

  await click('main [aria-label^="Checklist"]');
  await until(async () => outside().includes('- [ ]'), 'the checklist');
  await type('Note text', 'Intro\n\n- [ ] first task');
  await until(async () => outside().includes('first task'), 'the task');
  await run(`document
    .querySelector('textarea[aria-label="Note text"]')
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }))`);
  await until(() => run(`!!document.querySelector('.markdown input[type=checkbox]')`), 'the checkbox');
  await click('.markdown input[type=checkbox]');
  await until(async () => outside().includes('- [x] first task'), 'the tick');
  check('the formatting bar and checklists work', true);

  await clickText('main button', 'Edit');
  await until(() => run(`!!document.querySelector('[aria-label="Add a sketch"]')`), 'the formatting bar');
  await click('[aria-label="Add a sketch"]');
  await until(() => run(`!!document.querySelector('[role=dialog] svg[viewBox="0 0 960 540"]')`), 'the drawing area');
  // react needs a moment between the events, like with a real mouse
  await run(`(async () => {
    const area = document.querySelector('[role=dialog] svg[viewBox="0 0 960 540"]');
    const { left, top } = area.getBoundingClientRect();
    area.setPointerCapture = () => {};
    for (const [type, x, y] of [['down', 60, 60], ['move', 120, 90], ['move', 180, 140], ['up', 180, 140]]) {
      const place = { clientX: left + x, clientY: top + y };
      area.dispatchEvent(new PointerEvent('pointer' + type, { bubbles: true, pointerId: 1, buttons: 1, ...place }));
      await new Promise((done) => setTimeout(done, 30));
    }
  })()`);
  await until(() => run(`!!document.querySelector('[role=dialog] svg[viewBox="0 0 960 540"] path')`), 'a line');
  await clickText('[role=dialog] button', 'Save sketch');
  await until(async () => outside().includes('![Sketch]'), 'the sketch');
  await until(() => run(`!!document.querySelector('.markdown svg path')`), 'the picture');
  check(
    'sketches are saved as svg files',
    readdirSync(join(env.NOTED_DIR, '.sketches')).some((name) => name.endsWith('.svg')),
  );

  const pastePicture = (area: string) => `(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 40;
    const picture = await new Promise((done) => canvas.toBlob(done));
    const data = new DataTransfer();
    data.items.add(new File([picture], 'image.png', { type: 'image/png' }));
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data });
    document.querySelector('textarea[aria-label="${area}"]').dispatchEvent(event);
  })()`;
  await choose('New from template: Finding');
  await until(() => run(`document.activeElement?.getAttribute('aria-label') === 'Title'`), 'the template');
  await run(`document.execCommand('insertText', false, 'Token leak')`);
  await type('Note text', '## Summary\n\nThe page shows token=abcd1234.\n\n## Steps to reproduce\n\n1. Open it');
  await run(pastePicture('Note text'));
  await until(has('![Screenshot](../.images/'), 'the screenshot');
  await run(`document
    .querySelector('textarea[aria-label="Note text"]')
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }))`);
  await until(() => run(`document.querySelector('.markdown img')?.naturalWidth === 40`), 'the picture on screen');
  check('screenshots can be pasted into a template', await has('title: "Token leak"')());

  await choose('Write a bug report');
  const report = '[role=dialog] textarea[aria-label="Bug report"]';
  await until(() => run(`document.querySelector('${report}')?.value.startsWith('# Token leak')`), 'the report');
  const reportText = await run(`document.querySelector('${report}').value`);
  check(
    'a bug report hides secrets and keeps the steps',
    !reportText.includes('abcd1234') && reportText.includes('1. Open it') && reportText.includes('## Impact'),
    reportText,
  );
  await clickText('[role=dialog] button', 'Save to Downloads');
  const reportFolder = join(env.NOTED_REPORT_DIR, 'token-leak');
  await until(async () => existsSync(join(reportFolder, 'report.md')), 'the report folder');
  const [picture] = readdirSync(reportFolder).filter((name) => name.endsWith('.png'));
  check(
    'a saved report brings its pictures',
    !!picture && readFileSync(join(reportFolder, 'report.md'), 'utf8').includes(`](${picture})`),
  );

  await click('main [aria-label="More actions"]');
  await until(() => run(`!!document.querySelector('[role=menuitem]')`), 'the note menu');
  await clickText('[role=menuitem]', 'Save as template');
  await until(async () => (await call('list_templates')).length === 1, 'the template');
  await choose('New from template: Token leak');
  await until(() => run(`document.querySelector('textarea[aria-label="Title"]').value === ''`), 'the new note');
  const count = files().length;
  await openRow('outside');
  await Bun.sleep(300);
  check('own templates work, and untouched ones leave no note', files().length === count);

  await call('save_note', {
    note: {
      project: project.id,
      title: 'Paths',
      body: '"C:\\no such folder\\poc.js"\n\n```js\nalert(1)\n```',
      kind: 'note',
      status: 'none',
    },
  });
  await shows(row, 'Paths');
  await openRow('Paths');
  await until(() => run(`!!document.querySelector('.markdown a[data-path]')`).catch(() => false), 'the path');
  check(
    'code boxes have a copy button',
    await run(`!!document.querySelector('.markdown pre + [aria-label="Copy code"]')`),
  );
  await click('.markdown a');
  await shows('body', 'This file does not exist any more');
  const share = await call('show_file', { path: '\\\\server\\share\\x.js' }).catch(String);
  check('paths are links, but never to a network share', String(share).includes('Only files on this computer'), share);
  await openRow('outside');

  await call('set_color', { project: project.id, color: 'teal' });
  await until(
    () => run(`!!document.querySelector('[aria-label="Projects"] [data-color="teal"]')`),
    'the project color',
  );
  check('projects can have a color', true);

  await clickText('[aria-label="Notes"] button', 'Plan');
  await shows('main section h2', 'To do');
  await run(`(() => {
    const data = new DataTransfer();
    const send = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
    const note = [...document.querySelectorAll('${row} button')].find((el) => el.textContent.includes('outside'));
    const column = document.querySelector('section[aria-label="Doing"]');
    send(note, 'dragstart');
    send(column, 'dragover');
    send(column, 'drop');
  })()`);
  await until(async () => /plan: "?doing/.test(outside()), 'the plan');
  await shows('section[aria-label="Doing"] li', 'outside');
  check('notes can be dragged onto the board', true);

  const other = await call('create_project', { name: 'Second' });
  const moving = await call('save_note', {
    note: { project: project.id, title: 'Moves away', body: '', kind: 'note', status: 'none' },
  });
  await call('move_note', { project: project.id, id: moving.id, to: other.id });
  await call('rename_project', { project: other.id, name: 'Renamed' });
  await shows('[aria-label="Projects"]', 'Renamed');
  check('notes move between projects', (await call('list_notes', { project: other.id })).length === 1);
  const gone = await call('trash_project', { project: other.id });
  await until(
    async () => !(await run(`document.querySelector('[aria-label="Projects"]').textContent.includes('Renamed')`)),
    'the project',
  );
  await call('restore', { key: gone });
  await shows('[aria-label="Projects"]', 'Renamed');
  check('a project comes back from the trash', (await call('list_notes', { project: other.id })).length === 1);

  // sections: made in the sidebar, sorted by dragging, and kept in a file
  const sidebarText = () => run(`document.querySelector('[aria-label="Projects"]').innerText`);
  const sections = () => {
    const file = join(env.NOTED_DIR, '.sections.json');
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  };
  const addSection = async (name: string) => {
    await click('[aria-label="Projects"] [aria-label="New section"]');
    await until(() => run(`!!document.querySelector('input[aria-label="Section name"]')`), 'the name field');
    await run(`(() => {
      const input = document.querySelector('input[aria-label="Section name"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(name)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await run(`document.querySelector('input[aria-label="Section name"]').form.requestSubmit()`);
    await until(() => run(`!!document.querySelector('section[aria-label="${name}"]')`), `the section ${name}`);
  };
  /** Drags one element onto the upper or lower part of another. */
  const dragTo = (from: string, to: string, part: number) =>
    run(`(() => {
      const data = new DataTransfer();
      const target = document.querySelector(${JSON.stringify(to)});
      const { top, height } = target.getBoundingClientRect();
      const send = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data, clientY: top + height * ${part} }));
      send(document.querySelector(${JSON.stringify(from)}), 'dragstart');
      send(target, 'dragover');
      send(target, 'drop');
    })()`);
  const names = () =>
    sections()
      .map((section: { name: string }) => section.name)
      .join();
  await addSection('Work');
  await addSection('Later');
  const own = (id: string) => `[data-project="${id}"]`;
  await dragTo(`${own(project.id)} button`, 'section[aria-label="Work"]', 0.2);
  await until(async () => sections()[0]?.projects.join() === project.id, 'the project in its section');
  await dragTo(`${own(other.id)} button`, own(project.id), 0.2);
  await until(async () => sections()[0].projects.join() === `${other.id},${project.id}`, 'the sorted projects');
  check('projects can be dragged into sections and sorted', true);
  await dragTo('section[aria-label="Work"] button', 'section[aria-label="Later"]', 0.8);
  await until(async () => names() === 'Later,Work', 'the sorted sections');
  check('sections can be sorted', true);
  await clickText('section[aria-label="Work"] button', 'Work');
  await until(async () => !(await sidebarText()).includes('Renamed'), 'folding the section');
  await run(`location.reload()`).catch(() => {});
  await shows(row, 'outside');
  check('a section stays folded after a restart', !(await sidebarText()).includes('Renamed'));
  await clickText('section[aria-label="Work"] button', 'Work');
  await shows('[aria-label="Projects"]', 'Renamed');
  await dragTo(`${own(other.id)} button`, '[aria-label="Projects"] ul:last-of-type', 0.5);
  await until(async () => sections()[1].projects.join() === project.id, 'taking a project out');
  check('a project can leave its section', (await call('list_projects')).length === 2);

  // leaves an autostart that is already on alone
  if (!(await call('starts_with_windows'))) {
    await call('set_start_with_windows', { enabled: true });
    const on = await call('starts_with_windows');
    await call('set_start_with_windows', { enabled: false });
    check('starting with windows can be switched', on && !(await call('starts_with_windows')));
  }

  const projectsWidth = () => run(`document.getElementById('projects').getBoundingClientRect().width`);
  const notesWidth = () => run(`document.getElementById('notes').getBoundingClientRect().width`);
  const listWidth = await notesWidth();
  const noteSize = () => run(`getComputedStyle(document.documentElement).getPropertyValue('--note-size')`);
  await choose('Larger text');
  await until(async () => (await noteSize()) === '16px', 'the larger text');
  await press('b', true);
  await until(async () => (await projectsWidth()) < 2, 'hiding projects');
  check('hiding projects gives the space to the open note', Math.abs((await notesWidth()) - listWidth) < 2);
  await run(`location.reload()`).catch(() => {});
  await shows(row, 'outside');
  const size = await noteSize();
  check('column and text sizes survive a restart', (await projectsWidth()) < 2 && size === '16px', size);
  await choose('Reset sizes');
  await until(async () => Math.abs((await projectsWidth()) - 220) < 2, 'the reset');
  check('sizes can be reset', true);

  const setup = await call('setup_info');
  const update = await call('check_update').catch(String);
  check('a copy built from source does not update itself', String(update).includes('built from source'), update);
  check('setup knows the program', setup.program.toLowerCase().endsWith('noted.exe'), setup);
  console.log('    quick capture shortcut:', setup.shortcut ?? 'taken by another app');

  // same event the shortcut sends, without pressing keys on the desktop
  await call('plugin:event|emit', { event: 'capture-opened' });
  await until(
    () => capture!(`document.querySelector('[aria-label="Project"]').textContent === 'Test Target'`),
    'the capture window',
  );
  await capture(`(() => {
    const area = document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, 'Quick thought');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await until(() => capture!(`!document.querySelector('[type=submit]').disabled`), 'the add button');
  await capture(pastePicture('Quick note'));
  await until(
    () => capture!(`document.querySelector('textarea').value.includes('![Screenshot]')`),
    'a quick screenshot',
  );
  await capture(`document.querySelector('[type=submit]').click()`);
  await shows(row, 'Quick thought');
  check('quick capture saves into the project', true);

  // puff searches the notes on this computer
  await click('[aria-label="Ask Puff about your notes"]');
  const field = '[aria-label="Ask Puff"] input[aria-label="Ask about your notes"]';
  await until(() => run(`!!document.querySelector('${field}')`), 'the chat with Puff');
  await run(`(() => {
    const input = document.querySelector('${field}');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Did I check the invite?');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await until(() => run(`!document.querySelector('[aria-label="Ask"]').disabled`), 'the ask button');
  await click('[aria-label="Ask"]');
  await shows('[aria-label="Ask Puff"]', 'was a dead end');
  await clickText('[aria-label="Ask Puff"] button', 'Invite check');
  await until(
    () => run(`document.querySelector('textarea[aria-label="Title"]')?.value === 'Invite check'`),
    'the note',
  );
  await click('[aria-label="Ask Puff"] [aria-label="Close"]');
  await until(async () => !(await run(`!!document.querySelector('[aria-label="Ask Puff"]')`)), 'closing the chat');
  check('puff finds dead ends and opens them', true);
  const asked = await call('ask_puff', {
    project: 'nope',
    question: 'Hi',
    ids: [],
    earlier: [],
    options: { model: '', writes: false, detailed: false },
  }).catch(String);
  check('puff sends nothing from private projects', String(asked).includes('private'), asked);

  // every setting, changed in the window like a person would and checked by what it does
  const rule = (name: string) => run(`getComputedStyle(document.documentElement).getPropertyValue('${name}')`);
  const stored = async (key: string) => JSON.parse(await run(`localStorage.getItem('settings')`))[key];
  const openTab = async (tab: string) => {
    await press(',');
    await until(() => run(`!!document.querySelector('[role=dialog] nav')`), 'the settings');
    await clickText('[role=dialog] nav button', tab);
  };
  const closeWindow = async () => {
    await click('[role=dialog] [aria-label="Close"]');
    await until(async () => !(await run(`!!document.querySelector('[role=dialog]')`)), 'closing the settings');
  };
  const pick = async (label: string, option: string) => {
    await run(`[...document.querySelectorAll('[role=dialog] button')]
      .find((el) => el.getAttribute('aria-label')?.includes('${label}') || el.parentElement.getAttribute('aria-label') === '${label}').click()`);
    await until(() => run(`!!document.querySelector('[role=option]')`), `the ${label} list`);
    await clickText('[role=option]', option);
    await until(async () => !(await run(`!!document.querySelector('[role=option]')`)), 'closing the list');
  };
  const paste = () =>
    run(`(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'GET /teams HTTP/1.1\\nHost: example.test');
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data });
      return !document.querySelector('textarea[aria-label="Note text"]').dispatchEvent(event);
    })()`);
  const writing = () =>
    run(`({
      bar: !!document.querySelector('main [aria-label^="Checklist"]'),
      spelling: document.querySelector('textarea[aria-label="Note text"]').spellcheck,
      words: /\\d+ words?/.test(document.querySelector('main').textContent),
    })`);

  await openTab('AI');
  await pick('Chat window', 'Normal panel');
  await click('input[aria-label="Puff uses Claude Code"]');
  await until(() => run(`!!document.querySelector('input[aria-label="Let Puff change things"]')`), 'the puff settings');
  await pick('Model', 'Sonnet');
  await pick('Answers', 'Detailed');
  await click('input[aria-label="Let Puff change things"]');
  check(
    'the ai settings are kept',
    (await stored('puffModel')) === 'sonnet' &&
      (await stored('puffLength')) === 'detailed' &&
      (await stored('puffWrites')) === false,
  );
  // nothing is asked, so this test never talks to an ai
  await click('input[aria-label="Puff uses Claude Code"]');
  await closeWindow();
  await click('[aria-label="Ask Puff about your notes"]');
  await until(() => run(`!!document.querySelector('${field}')`), 'the normal panel');
  check('the chat can be a normal panel', !(await run(`!!document.querySelector('.puff-breath, .mascot')`)));
  await click('[aria-label="Ask Puff"] [aria-label="Close"]');

  await openTab('Appearance');
  await pick('Theme', 'Dark');
  // looks at the real color, because windows itself can be light or dark
  const background = () => run(`getComputedStyle(document.body).backgroundColor`);
  await Bun.sleep(300);
  const dark = await background();
  await pick('Theme', 'Light');
  await Bun.sleep(300);
  const light = await background();
  check('light and dark change the colors', light === 'rgb(255, 255, 255)' && dark !== light, { light, dark });
  await click('[role=dialog] [aria-label="Violet"]');
  await until(async () => (await rule('--color-accent-500')).includes('#7c3aed'), 'the color');
  await until(
    () => capture!(`document.documentElement.style.getPropertyValue('--accent') === '#7c3aed'`),
    'the color in the quick note window',
  );
  check('the color changes in both windows', true);
  await pick('Sidebar', 'Floating');
  await until(() => run(`!!document.querySelector('[aria-label="Fold the sidebar"]')`), 'the floating sidebar');
  await pick('Note font', 'Serif');
  await pick('Page width', 'Wide');
  await click('[role=dialog] [aria-label="Larger text"]');
  await until(async () => (await rule('--note-size')) === '16px', 'the larger text');
  check(
    'font, width and size can be changed',
    (await rule('--note-font')).includes('Charter') && (await rule('--page-width')) === '64rem',
  );
  await run(`location.reload()`).catch(() => {});
  await shows(row, 'outside');
  check(
    'the look survives a restart',
    (await rule('--accent')) === '#7c3aed' && (await rule('--page-width')) === '64rem',
  );
  await click('[aria-label="Fold the sidebar"]');
  await until(async () => Math.abs((await projectsWidth()) - 76) < 2, 'the folded sidebar');
  await run(`location.reload()`).catch(() => {});
  await shows(row, 'outside');
  await until(() => run(`!!document.querySelector('[aria-label="Unfold the sidebar"]')`), 'the folded sidebar again');
  const icons = await run(`!!document.querySelector('[aria-label="Projects"] [aria-label="Test Target"]')`);
  await openTab('Appearance');
  await pick('Sidebar', 'Simple');
  await until(async () => (await projectsWidth()) < 2, 'the hidden sidebar');
  check('the floating sidebar folds to icons', icons);
  await clickText('[role=dialog] button', 'Reset appearance');
  await until(async () => (await rule('--accent')) === '' && (await rule('--note-size')) === '15px', 'the reset');
  check('the look can be reset', (await stored('theme')) === 'system' && (await rule('--page-width')) === '48rem');
  await closeWindow();

  await click('[aria-label="New note"]');
  await until(() => run(`document.querySelector('textarea[aria-label="Note text"]')?.value === ''`), 'the editor');
  await type('Note text', 'Settings check with some words');
  await until(async () => (await writing()).words, 'the word count');
  const first = { ...(await writing()), pasted: await paste() };
  const switchAll = async () => {
    await openTab('Writing');
    for (const name of ['Formatting bar', 'Smart paste', 'Check spelling', 'Word count']) {
      await click(`input[aria-label="${name}"]`);
      await Bun.sleep(50);
    }
    await closeWindow();
  };
  await switchAll();
  const switched = { ...(await writing()), pasted: await paste() };
  await switchAll();
  const both = JSON.stringify([first, switched]);
  check(
    'formatting bar, smart paste, spelling and word count switch',
    first.bar &&
      !first.spelling &&
      first.words &&
      first.pasted &&
      !switched.bar &&
      switched.spelling &&
      !switched.words &&
      !switched.pasted,
    both,
  );

  await openTab('General');
  const quick = '[role=dialog] [aria-label^="Quick note shortcut"]';
  await click(quick);
  await shows(quick, 'Press the new keys');
  await run(`document.querySelector('${quick}').dispatchEvent(new KeyboardEvent('keydown', {
    key: 'F9', code: 'F9', ctrlKey: true, altKey: true, shiftKey: true, bubbles: true, cancelable: true }))`);
  await until(async () => (await call('setup_info')).shortcut === 'Ctrl+Alt+Shift+F9', 'the new shortcut');
  check('the quick note shortcut can be changed', (await stored('shortcut')) === 'Ctrl+Alt+Shift+F9');
  const autostart = await call('starts_with_windows');
  if (!autostart) {
    await click('input[aria-label="Start with Windows"]');
    await until(() => call('starts_with_windows'), 'starting with windows');
    await click('input[aria-label="Start with Windows"]');
    await until(async () => !(await call('starts_with_windows')), 'not starting with windows');
    check('the start with windows switch works', true);
  }
  await closeWindow();

  const write = async (text: string) => {
    await click('[aria-label="New note"]');
    await until(() => run(`document.querySelector('textarea[aria-label="Note text"]')?.value === ''`), 'the editor');
    await type('Note text', text);
  };
  const switchBackground = async () => {
    await press(',');
    await until(() => run(`!!document.querySelector('input[aria-label="Keep running when closed"]')`), 'the settings');
    await click('input[aria-label="Keep running when closed"]');
    await Bun.sleep(300);
    await click('[role=dialog] [aria-label="Close"]');
    await until(async () => !(await run(`!!document.querySelector('[role=dialog]')`)), 'closing the settings');
  };
  await switchBackground();
  await write('Kept in the background');
  await click('[aria-label="Close"]');
  await until(async () => !(await call('plugin:window|is_visible', { label: 'main' })), 'the window to hide');
  check('the app can stay in the background', app.exitCode === null && (await has('Kept in the background')()));
  await switchBackground();
  await write('Last words');
  void run(`document.querySelector('[aria-label="Close"]').click()`);
  await Promise.race([app.exited, Bun.sleep(5000)]);
  check(
    'closing the app saves the open note',
    app.exitCode !== null && (await has('Last words')()),
    `exit code ${app.exitCode}`,
  );
  const kept = JSON.parse(readFileSync(sizes, 'utf8'));
  check('both window sizes are saved on close', kept.main?.width === 1700 && kept.capture?.width > 0, kept);

  // it was hidden when it closed, and must not start hidden
  second = Bun.spawn([exe], { env, stdout: 'inherit', stderr: 'inherit' });
  const page = await until(async () => {
    const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    return list.find((item: any) => item.type === 'page' && !item.url.includes('capture'));
  }, 'the second start');
  const again = await connect(page);
  const invoke = (name: string, args: object) =>
    again(`window.__TAURI_INTERNALS__.invoke('${name}', ${JSON.stringify(args)})`);
  await until(() => again(`!!document.querySelector('${row}')`), 'the notes');
  check('the window is back after a restart', await invoke('plugin:window|is_visible', { label: 'main' }));
  void invoke('plugin:event|emit', { event: 'quit' });
  await Promise.race([second.exited, Bun.sleep(5000)]);
  check('quit from the tray menu closes the app', second.exitCode !== null);
} catch (error) {
  check('run', false, error);
} finally {
  mcp.kill();
  app.kill();
  second?.kill();
  await app.exited;
  await Bun.sleep(1000);
  if (realSizes) writeFileSync(sizes, realSizes);
  else rmSync(sizes, { force: true });
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(failed ? 1 : 0);
