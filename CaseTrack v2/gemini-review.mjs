// This module only accepts known synthetic test IDs. Never accepts report text.
const cases = Object.freeze({
  "conflito-em-jogo": [
    "Duas pessoas se desintenderam no bazket pq discordaram das regras do jogo.",
    "Separei a briga. Comuniquei a equipe gestora. Os pais foram chamados."
  ].join('\n'),
  "objetos-na-sala": [
    "Durante o intervalo um estudante entrou na sala e jogou duas cadeiraz no chão.",
    "Rabiscou a lousa. Acompanhei o estudante a direção.",
    "Não sei o que aconteceu antes de ele entrar."
  ].join('\n'),
  "relato-de-terceiro": [
    "Uma professora informou q dois estudantes discutiram no corredor.",
    "Não vi o início. Conversei com os estudantes e avisei a coordenação.",
    "Não tive informação sobre o encaminhamento."
  ].join('\n')
});
const content = 'application/json; charset=utf-8';
const reply = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': content, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
});
function configured(env) {
  return Boolean(env.GEMINI_API_KEY) && /^gemini-[a-z0-9][a-z0-9-]{0,90}$/i.test(env.GEMINI_MODEL || '');
}
function promptFor(fixture) {
  return [
    'Revise o caso inteiramente fictício abaixo em português brasileiro, em linguagem jurídico-administrativa.',
    'Corrija ortografia, abreviações, concordância, regência, pontuação e melhore a fluidez. Entregue apenas o relato, em prosa, sem títulos, listas ou comentários.',
    'Preserve primeira pessoa quando usada, e diferencie o que o autor viu do que terceiros disseram. Preserve os fatos, quantidade, atos atribuídos e todas as incertezas.',
    'Não invente nomes, contexto, destinatários, motivos, ações ou desfecho. Não atribua culpa, intenção, sanção nem tipificação legal.',
    'Proteção integral, respeito mútuo e diálogo orientam o modo de registrar; não adicione essas ideias ao relato, nem cite a lei, o PPP ou o Regimento como se decidissem o caso.',
    '<relato_ficticio>', fixture, '</relato_ficticio>'
  ].join('\n');
}
export async function geminiReview(request, env, upstream = globalThis.fetch) {
  if (request.method === 'GET') {
    return reply({ ready: configured(env), mode:'synthetic-only', cases:Object.keys(cases) });
  }
  if (request.method !== 'POST') return reply({error:'método não permitido'},405);
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply({error:'origem não permitida'},403);
  if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return reply({error:'formato inválido'},415);
  // Narrow selection contract: reject all extra properties and all non-allowlisted IDs.
  let payload;
  try {
    const size = Number(request.headers.get('content-length'));
    if (size > 256) return reply({error:'pedido inválido'},413);
    const text = await request.text();
    if (text.length > 256) return reply({error:'pedido inválido'},413);
    payload = JSON.parse(text);
  } catch { return reply({error:'pedido inválido'},400); }
  if (!payload || typeof payload !== 'object' || Object.keys(payload).length !== 1 ||
      typeof payload.caseId !== 'string' || !Object.hasOwn(cases,payload.caseId)) {
    return reply({error:'só são aceitos exemplos fictícios predefinidos'},400);
  }
  if (!configured(env)) return reply({error:'Gemini ainda não configurado neste ambiente'},503);
  const original = cases[payload.caseId];
  try {
    const response = await upstream('https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(env.GEMINI_MODEL) + ':generateContent', {
      method:'POST',
      headers:{'content-type':'application/json', 'x-goog-api-key':env.GEMINI_API_KEY},
      body:JSON.stringify({ contents:[{parts:[{text:promptFor(original)}]}] }),
      signal:AbortSignal.timeout(22000),
      redirect:'error'
    });
    if (!response.ok) return reply({error:'Gemini indisponível, bloqueou a solicitação ou excedeu a cota'},502);
    const result = await response.json();
    const text = result.candidates?.[0]?.content?.parts?.filter(p=>!p.thought && typeof p.text==='string').map(p=>p.text).join('').trim();
    if (!text || text.length > 12000 || /^\s*(?:[#*-]\s|\d+\.\s|(?:Relato|Conclusão|Providências)\s*:)/imu.test(text)) {
      return reply({error:'o Gemini não devolveu um relato corrido válido'},502);
    }
    return reply({original, revised:text, source:'gemini', mode:'synthetic-only'});
  } catch { return reply({error:'não foi possível concluir a revisão com o Gemini'},502); }
}
