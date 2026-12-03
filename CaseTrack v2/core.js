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
  function normalizeNarrative(value) {
    return cleanText(value).replace(/\r\n?/g, '\n').split(/\n{2,}/)
      .map(function (paragraph) {
        const text = paragraph.split('\n').map(s => s.trim()).filter(Boolean).join(' ');
        if (!text) return '';
        const formal = text.replace(/^pedi que\b/iu, 'Solicitei que');
        const first = formal.replace(/^(\p{Ll})/u, letter => letter.toLocaleUpperCase('pt-BR'));
        return /[\p{L}\p{N}]$/u.test(first) ? first + '.' : first;
      }).filter(Boolean).join('\n\n');
  }
  function valuesInOrder(input) {
    return ['facts', 'actions', 'communication', 'outcome'].map(k => cleanText(input[k])).filter(Boolean);
  }
  function narratives(input) {
    const original = valuesInOrder(input);
    return { original: original.join('\n\n'), suggested: original.map(normalizeNarrative).join('\n\n') };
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
