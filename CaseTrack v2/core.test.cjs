'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./core.js');

test('Os campos de formulário produzem prosa em ordem, sem cabeçalho ou fatos inventados', () => {
  const pair = core.narratives({
    facts: 'observei uma discussão no pátio', actions: 'solicitei que se afastassem',
    communication: 'comuniquei à coordenação.', outcome: ' ', date: '2026-12-03',
    students: [{ name: 'Estudante Fictício', classroom: '3A' }]
  });
  assert.equal(pair.original, 'observei uma discussão no pátio\n\nsolicitei que se afastassem\n\ncomuniquei à coordenação.');
  assert.equal(pair.suggested, 'Observei uma discussão no pátio.\n\nSolicitei que se afastassem.\n\nComuniquei à coordenação.');
});
test('preserva diálogos, acentos e o conteúdo aprovado; rejeita marcações pendentes', () => {
  assert.equal(core.narratives({ facts: 'A estudante disse: “Não vi!”' }).suggested, 'A estudante disse: “Não vi!”');
  assert.equal(core.approvedText('Parágrafo 1.\n\nParágrafo 2.'), 'Parágrafo 1.\n\nParágrafo 2.');
  assert.equal(core.approvedText('[[REVISAR: não resolvido]]'), null);
  assert.equal(core.approvedText('   '), null);
});
test('a persistência só aceita a etapa, sem serializar campos', () => {
  const values = new Map();
  const storage = {
    setItem: (k, v) => values.set(k, v), getItem: k => values.get(k), removeItem: k => values.delete(k)
  };
  assert.equal(core.saveStage(storage, 2), true);
  assert.deepEqual([...values], [['casetrack-v2.progress-stage.v1', '3']]);
  assert.equal(core.readStage(storage), 2);
  assert.equal(core.saveStage(storage, 4), false);
  assert.equal(core.saveStage(storage, { facts: 'RELATO FICTÍCIO' }), false);
  values.set(core.STAGE_KEY, '{"step":2,"person":"Fictício"}');
  assert.equal(core.readStage(storage), null);
  assert.equal(core.clearStage(storage), true);
  assert.equal(values.size, 0);
  assert.equal(core.readStage(undefined), null);
});
test('microfone só se habilita com pt-BR local disponível, sem fallback externo', async () => {
  class Ready {
    processLocally = false;
    static async available(options) {
      assert.deepEqual(options, { langs: ['pt-BR'], processLocally: true });
      return 'available';
    }
  }
  class Missing extends Ready { static async available() { return 'downloadable'; } }
  class Wrong { static async available() { return 'available'; } }
  assert.equal(await core.hasLocalSpeech(Ready), true);
  assert.equal(await core.hasLocalSpeech(Missing), false);
  assert.equal(await core.hasLocalSpeech(Wrong), false);
  assert.equal(await core.hasLocalSpeech(undefined), false);
  assert.equal(core.localRecognizer(Ready).processLocally, true);
  assert.throws(() => core.localRecognizer(Wrong));
});
test('data do cabeçalho usa formato brasileiro', () => {
  assert.equal(core.formatDate('2026-12-03'), '03/12/2026');
});

test('padroniza o pedido sem mudar a providência nem introduzir enquadramento', () => {
  assert.equal(core.narratives({ actions: 'pedi que se afastassem' }).suggested, 'Solicitei que se afastassem.');
  assert.equal(core.narratives({ facts: 'Segundo a professora, houve uma discussão' }).suggested, 'Segundo a professora, houve uma discussão.');
});
