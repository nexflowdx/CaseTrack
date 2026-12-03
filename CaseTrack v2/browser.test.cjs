'use strict';
// Optional browser smoke test: require Playwright and either its browser or CHROMIUM_PATH.
const { chromium } = require('playwright');
const { strict: assert } = require('node:assert');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const files = new Map([['/', 'index.html'], ...['index.html','core.js','app.js','style.css','sw.js'].map(a => ['/' + a, a])]);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
(async () => {
  const server = createServer(async (req, res) => {
    const file = files.get(new URL(req.url, 'http://localhost').pathname);
    if (!file) { res.writeHead(404); res.end(); return; }
    res.setHeader('Content-Type', types[file.split('.').at(-1)] + '; charset=utf-8');
    res.end(await readFile(join(__dirname, file)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      headless: true,
      args: ['--no-sandbox']
    });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (!request.url().startsWith(base + '/')) external.push(request.url()); });
    await page.addInitScript(() => {
      window.print = () => { window.testPrints = (window.testPrints || 0) + 1; };
      // Microphone is simulated. No physical microphone or language pack is exercised.
      window.SpeechRecognition = class {
        processLocally = false;
        static async available(config) {
          if (!config.processLocally || config.langs[0] !== 'pt-BR') throw Error('Invalid speech gate');
          return 'available';
        }
        start() {
          if (this.processLocally !== true) throw Error('Remote speech not allowed');
          this.onstart();
          this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'O estudante retornou à sala.' }], { isFinal: true })] });
        }
        stop() { this.onend(); }
        abort() { this.onend(); }
      };
    });
    await page.goto(base);
    await page.locator('#next').click();
    assert.match(await page.locator('#feedback').innerText(), /obrigatório/);
    const fillFirst = async () => {
      await page.locator('#date').fill('2026-12-03');
      await page.locator('#time').fill('10:35');
      await page.locator('#place').fill('Quadra fictícia');
    };
    await fillFirst();
    await page.locator('#next').click();
    const student = async (i, name, classroom) => {
      const row = page.locator('.student-row').nth(i);
      await row.getByLabel('Nome').fill(name);
      await row.getByLabel('Turma').fill(classroom);
    };
    const long = 'Pessoa Fictícia de Albuquerque dos Santos da Silva Nascimento do Vale Costa e Moreira da Conceição de Andrade Ferreira dos Reis e Silva de Moura';
    await student(0, long, '5º A');
    await page.locator('#add-student').click();
    await student(1, 'Pessoa de Teste', '6º B');
    await page.locator('#next').click();
    await page.locator('#facts').fill('observei um desacordo');
    await page.locator('#dictate').click();
    await page.locator('#dictate-cancel').click();
    assert.equal(await page.locator('#facts').inputValue(), 'observei um desacordo');
    await page.locator('#dictate').click();
    await page.locator('#dictate').click();
    assert.match(await page.locator('#facts').inputValue(), /O estudante retornou à sala\./);
    const stored = await page.evaluate(() => Object.entries(localStorage));
    assert.deepEqual(stored, [['casetrack-v2.progress-stage.v1', '3']]);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cachePaths = await page.evaluate(async () => {
      const [key] = await caches.keys();
      return (await (await caches.open(key)).keys()).map(r => new URL(r.url).pathname).sort();
    });
    assert.deepEqual(cachePaths, ['/app.js','/core.js','/index.html','/style.css']);
    await context.setOffline(true);
    await page.reload();
    await page.locator('#resume-go').click();
    assert.equal(await page.locator('#facts').inputValue(), '');
    assert.equal(await page.locator('#date').inputValue(), '');
    assert.equal(await page.locator('.student-row').first().getByLabel('Nome').inputValue(), '');
    await page.locator('#back').click(); await page.locator('#back').click();
    await fillFirst(); await page.locator('#next').click();
    await student(0, long, '5º A');
    for (let i = 1; i < 39; i++) {
      await page.locator('#add-student').click();
      await student(i, 'Estudante Fictício ' + (i + 1) + ' de Sobrenome de Homologação', i % 2 ? '6º B' : '5º A');
    }
    await page.locator('#next').click();
    await page.locator('#facts').fill('observei um desacordo no corredor');
    await page.locator('#next').click();
    await page.locator('#actions').fill('solicitei que se afastassem');
    await page.locator('#recorder').fill('Funcionário Fictício');
    await page.locator('#next').click();
    assert.equal(await page.locator('#original').innerText(), 'observei um desacordo no corredor\n\nsolicitei que se afastassem');
    assert.equal(await page.locator('#revised').inputValue(), 'Observei um desacordo no corredor.\n\nSolicitei que se afastassem.');
    await page.locator('#revised').fill('Observei um desacordo no corredor.\n\nSolicitei que se afastassem em seguida.');
    await page.locator('#next').click();
    assert.equal(await page.evaluate(() => window.testPrints), 1);
    assert.equal(await page.locator('#print-students tr').count(), 39);
    assert.equal(await page.locator('#print-students tr').first().locator('td').first().textContent(), long);
    assert.match(await page.locator('#print-narrative').textContent(), /em seguida/);
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    await page.pdf({ path: process.env.TEST_PDF || '/tmp/casetrack-v2-smoke.pdf', preferCSSPageSize: true });
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log('Browser OK: formulário móvel, 39 alunos, PDF, aprovação, voz simulada, recuperação offline e nenhum pedido externo.');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
