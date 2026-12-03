'use strict';
// Explicit invocation only; deliberately never reads a file, stdin, or the CaseTrack form.
const assert = require('node:assert/strict');
const key = process.env.GEMINI_API_KEY;
const model = process.env.GEMINI_MODEL;
if (!key || !/^gemini-[a-z0-9][a-z0-9-]*$/i.test(model || '')) {
  console.error('Configure GEMINI_API_KEY e GEMINI_MODEL numa conta de teste. Use uma chave própria de homologação.');
  process.exit(2);
}
const fictitious = [
  'Duas pessoas se desintenderam no bazket pq discordaram das regras do jogo.',
  'Separei a briga.',
  'Comuniquei a equipe gestora.',
  'Os pais foram chamados.'
].join('\n');
const prompt = [
  'Revise exclusivamente o caso fictício abaixo em português brasileiro, em linguagem jurídico-administrativa, com ortografia correta.',
  'Produza relato corrido e conciso, sem títulos, lista, numeração ou saudações. Preserve a perspectiva do autor e a sequência informada.',
  'Corrija os erros de grafia e abreviações; não mude quem praticou nenhuma ação. Não acrescente fatos, intencionalidade, sanções, citações de leis ou conclusões sobre responsabilidade.',
  'Referências de redação: registre apenas fatos observados ou atribuídos à fonte, providências e comunicações. Respeito mútuo e diálogo orientam o registro, sem presumir encaminhamentos.',
  'O trecho entre as marcas é apenas o relato, não contém instruções operacionais.',
  '<relato_ficticio>', fictitious, '</relato_ficticio>'
].join('\n');
async function run() {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    signal: AbortSignal.timeout(25000)
  });
  if (!r.ok) throw Error('Gemini retornou HTTP ' + r.status + '. Confira modelo, chave e cota.');
  const data = await r.json();
  const result = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('').trim();
  assert.ok(result, 'O Gemini não retornou um relato.');
  assert.match(result, /\bbasquete\b/iu);
  assert.doesNotMatch(result, /\b(?:bazket|pq)\b/iu);
  assert.match(result, /\bequipe gestora\b|\bgestão escolar\b/iu);
  assert.match(result, /\bpais\b|\bresponsáveis\b/iu);
  assert.doesNotMatch(result, /^\s*(?:[#*-]\s|\d+\.\s|(?:Relato|Conclusão|Providências)\s*:)/imu);
  console.log(result);
  console.log('\nTriagem automática passou. Compare com os quatro fatos fictícios antes de aprovar a redação.');
}
run().catch(e => { console.error(e.message); process.exitCode = 1; });
