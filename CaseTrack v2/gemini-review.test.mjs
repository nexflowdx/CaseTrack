import test from 'node:test';
import assert from 'node:assert/strict';
import { geminiReview } from './gemini-review.mjs';

const url = 'https://localhost/api/gemini-homologacao';
const env = {GEMINI_API_KEY:'fake-test-key',GEMINI_MODEL:'gemini-test'};
const post = (data, headers={}) => new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers}, body:JSON.stringify(data)});
test('nega qualquer texto do formulário, metadados ou ID fora da lista sem chamar Gemini', async () => {
  const noNetwork = () => { assert.fail('request should never be sent'); };
  for (const bad of [{caseId:'objetos-na-sala', relato:'não enviar'},
    {caseId:'relato real é rejeitado'}, {caseId:'__proto__'}, {nome:'não enviar'}]) {
    assert.equal((await geminiReview(post(bad),env,noNetwork)).status,400);
  }
  assert.equal((await geminiReview(post({caseId:'objetos-na-sala'},{origin:'https://fora.invalid'}),env,noNetwork)).status,403);
  assert.equal((await geminiReview(post({caseId:'objetos-na-sala'}),{},noNetwork)).status,503);
});
test('o caminho Gemini envia somente o exemplo conhecido e devolve a resposta real do provedor', async () => {
  const fake = 'O estudante lançou duas cadeiras ao chão durante o intervalo. Acompanhei-o à direção.';
  let requests = 0;
  const result = await geminiReview(post({caseId:'objetos-na-sala'}),env,async (target, params) => {
    requests++;
    assert.match(target,/^https:\/\/generativelanguage.googleapis.com\/v1beta\/models\/gemini-test:generateContent$/);
    assert.equal(params.headers['x-goog-api-key'],'fake-test-key');
    const text = JSON.parse(params.body).contents[0].parts[0].text;
    assert.match(text,/cadeiraz/);
    assert.doesNotMatch(text,/fake-test-key/);
    return Response.json({candidates:[{content:{parts:[{thought:true,text:'ignore'},{text:fake}]}}]});
  });
  assert.equal(requests,1);
  assert.equal(result.status,200);
  assert.equal(result.headers.get('cache-control'),'no-store');
  const data = await result.json();
  assert.equal(data.revised,fake);
  assert.equal(data.source,'gemini');
});
test('falhas e respostas com títulos não viram falsa aprovação Gemini', async () => {
  const out = await geminiReview(post({caseId:'relato-de-terceiro'}),env,async () =>
    Response.json({candidates:[{content:{parts:[{text:'Relato: texto'}]}}]}));
  assert.equal(out.status,502);
  assert.equal((await geminiReview(post({caseId:'relato-de-terceiro'}),env,async () => new Response('',{status:429}))).status,502);
});
