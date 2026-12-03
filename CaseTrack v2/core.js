(function (scope, create) {
  'use strict';
  const core = Object.freeze(create());
  if (typeof module === 'object' && module.exports) module.exports = core;
  else scope.CaseTrackV2 = core;
})(globalThis, function () {
  'use strict';
  const STEPS = ['Data, horário e local', 'Identificação dos envolvidos', 'Descrição dos fatos', 'Providências e encerramento'];
  const STAGE_KEY = 'casetrack-v2.progress-stage.v1';
  const cleanText = (value) => typeof value === 'string' ? value.trim() : '';
  function reviewUnquoted(text, field, startsParagraph) {
    let revised = text
      .replace(/\bbazket(?:e)?\b|\bbaskete?\b/giu, 'basquete')
      .replace(/\bderrepente\b/giu, 'de repente')
      .replace(/\bdesintenderam\b/giu, 'desentenderam')
      .replace(/\bocorr[êe]nciaa\b/giu, 'ocorrência')
      .replace(/\bpor\s+causa\s+que\b/giu, 'porque')
      .replace(/\b(esclareçer)\b/giu, 'esclarecer')
      .replace(/(\p{L})[ \t]+pq(?=[ \t]+\p{L})/giu, '$1 porque')
      .replace(/\bporque\s+se\s+desentenderam\b/giu, 'em razão de um desentendimento');
    if (startsParagraph && field === 'facts') {
      revised = revised
        .replace(/^(todos\s+os\s+)alunos\s+brigaram\b/iu, '$1estudantes se envolveram em um conflito')
        .replace(/^(dois|três|quatro)\s+alunos\s+brigaram\b/iu, '$1 estudantes se envolveram em um conflito')
        .replace(/\bno\s+pebolim\s+e\s+no\s+basquete\b/iu, 'durante as atividades de pebolim e basquete');
    }
    if (startsParagraph && field === 'actions') {
      revised = revised
        .replace(/^separei\s+a\s+briga\b/iu, 'Intervim e separei os envolvidos')
        .replace(/^intervi\b/iu, 'Intervim')
        .replace(/^pedi\s+que\b/iu, 'Solicitei que');
    }
    if (startsParagraph && field === 'communication') {
      revised = revised
        .replace(/^(?:comuniquei|avisei)\s+(?:o\s+ocorrido\s+)?(?:a|à)\s+(equipe gestora|coordenação|direção)\b/iu, 'Comuniquei o ocorrido à $1')
        .replace(/^comuniquei\s+aos\s+pais\b/iu, 'Comuniquei o ocorrido aos pais');
    }
    return revised;
  }
  function normalizeNarrative(value, field) {
    // Quoted speech is preserved verbatim. No fuzzy substitutions or guesses about names.
    return cleanText(value).replace(/\r\n?/g, '\n').split(/\n{2,}/)
      .map(function (paragraph) {
        const text = paragraph.split('\n').map(s => s.trim()).filter(Boolean).join(' ');
        if (!text) return '';
        // An unmatched opening double quote is treated as a quotation through the end.
        const revised = text.split(/("[^"]*(?:"|$)|“[^”]*(?:”|$)|«[^»]*(?:»|$)|‘[^’]*(?:’|$)|'[^']*')/u)
          .map((part, index) => index % 2 === 0 ? reviewUnquoted(part, field, index === 0) : part)
          .join('');
        const first = revised.replace(/^(\p{Ll})/u, letter => letter.toLocaleUpperCase('pt-BR'));
        return /[\p{L}\p{N}]$/u.test(first) ? first + '.' : first;
      }).filter(Boolean).join('\n\n');
  }
  function valuesInOrder(input) {
    return ['facts', 'actions', 'communication', 'outcome'].map(k => [k, cleanText(input[k])]).filter(([, value]) => Boolean(value));
  }
  function narratives(input) {
    const original = valuesInOrder(input);
    const suggested = original.map(([field, value]) => normalizeNarrative(value, field));
    const separator = suggested.join(' ').length > 580 ? '\n\n' : ' ';
    return { original: original.map(([,value]) => value).join('\n\n'), suggested: suggested.join(separator) };
  }
  function approvedText(text) {
    const candidate = cleanText(text);
    if (!candidate || candidate.length > 35000 || /\[\[REVISAR:/i.test(candidate)) return null;
    return candidate;
  }
  function formatDate(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : value;
  }
  function readStage(storage) {
    try {
      const value = storage.getItem(STAGE_KEY);
      return /^[1-4]$/.test(value || '') ? Number(value) - 1 : null;
    } catch { return null; }
  }
  function saveStage(storage, step) {
    if (!Number.isInteger(step) || step < 0 || step >= STEPS.length) return false;
    try {
      storage.setItem(STAGE_KEY, String(step + 1));
      return true;
    } catch { return false; }
  }
  function clearStage(storage) {
    try { storage.removeItem(STAGE_KEY); return true; }
    catch { return false; }
  }
  async function hasLocalSpeech(Recognition) {
    if (typeof Recognition !== 'function' || typeof Recognition.available !== 'function') return false;
    try {
      const probe = new Recognition();
      return 'processLocally' in probe &&
        (await Recognition.available({ langs: ['pt-BR'], processLocally: true })) === 'available';
    } catch { return false; }
  }
  function localRecognizer(Recognition) {
    const recognition = new Recognition();
    if (!('processLocally' in recognition)) throw Error('Transcrição local indisponível.');
    recognition.processLocally = true;
    if (recognition.processLocally !== true) throw Error('Transcrição local indisponível.');
    recognition.lang = 'pt-BR';
    recognition.continuous = true;
    recognition.interimResults = false;
    return recognition;
  }
  return { STEPS, STAGE_KEY, narratives, approvedText, formatDate, readStage, saveStage, clearStage, hasLocalSpeech, localRecognizer };
});
