'use strict';
(() => {
  const core = globalThis.CaseTrackV2;
  const $ = id => document.getElementById(id);
  const form = $('occurrence');
  const steps = [...form.querySelectorAll('[data-step]')];
  const list = $('students');
  const revised = $('revised');
  const next = $('next');
  const back = $('back');
  const printAgain = $('print-again');
  const factField = $('facts');
  const voiceButton = $('dictate');
  const voiceCancel = $('dictate-cancel');
  let storage;
  try { storage = globalThis.localStorage; } catch {}
  let step = 0, inReview = false, snapshot = null, approved = null;
  let voice = null;

  const make = (tag, text) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const val = id => $(id).value.trim();
  function message(text = '') {
    $('feedback').textContent = text;
    $('feedback').hidden = !text;
  }
  function rememberStage() {
    const saved = core.saveStage(storage, step);
    $('save-status').textContent = saved
      ? 'Só a etapa foi salva neste aparelho. Os dados da ficha não são guardados.'
      : 'Este navegador não conseguiu guardar a etapa. Os dados da ficha não são guardados.';
  }
  function refreshStudentLabels() {
    [...list.children].forEach((row, index) => {
      const n = index + 1;
      row.querySelector('legend').textContent = 'Estudante ' + n;
      row.querySelector('button').setAttribute('aria-label', 'Remover estudante ' + n);
      row.querySelector('button').hidden = list.children.length === 1;
    });
  }
  function addStudent(focus = false) {
    const row = make('fieldset');
    row.className = 'student-row';
    row.append(make('legend'));
    const grid = make('div'); grid.className = 'two';
    for (const [name, key, max] of [['Nome', 'name', 240], ['Turma', 'classroom', 48]]) {
      const label = make('label', name);
      const input = make('input');
      input.required = true;
      input.maxLength = max;
      input.autocomplete = 'off';
      input.dataset.studentField = key;
      label.append(input); grid.append(label);
    }
    row.append(grid);
    const remove = make('button', 'Remover');
    remove.type = 'button'; remove.className = 'secondary';
    remove.addEventListener('click', () => {
      const near = row.nextElementSibling || row.previousElementSibling;
      row.remove(); refreshStudentLabels(); rememberStage();
      (near?.querySelector('input') || $('add-student')).focus();
    });
    row.append(remove); list.append(row); refreshStudentLabels();
    if (focus) { row.querySelector('input').focus(); rememberStage(); }
  }
  function getData() {
    return {
      date: val('date'), time: val('time'), place: val('place'),
      students: [...list.children].map(row => ({
        name: row.querySelector('[data-student-field="name"]').value.trim(),
        classroom: row.querySelector('[data-student-field="classroom"]').value.trim()
      })),
      staff: val('staff'), facts: val('facts'), actions: val('actions'),
      communication: val('communication'), outcome: val('outcome'), recorder: val('recorder')
    };
  }
  function setStep(index, focus = true, save = true) {
    step = index; inReview = false; approved = null;
    $('document').hidden = true;
    steps.forEach((section, i) => { section.hidden = i !== index; });
    $('review').hidden = true;
    $('step-number').textContent = 'Etapa ' + (index + 1) + ' de 4';
    $('progress').value = index + 1;
    back.hidden = index === 0;
    next.hidden = false;
    printAgain.hidden = true;
    next.textContent = index === 3 ? 'Concluir preenchimento' : 'Próximo';
    message();
    if (save) rememberStage();
    if (focus) steps[index].querySelector('h2').focus();
  }
  function invalidField(section) {
    return [...section.querySelectorAll('input, textarea')].find(el =>
      !el.checkValidity() || (el.required && !el.value.trim()));
  }
  function indicate(field, index) {
    if (index !== step || inReview) setStep(index);
    message('Confira o campo obrigatório indicado antes de continuar.');
    field.focus();
    field.reportValidity();
  }
  function appendMeta(target, data, includeRecorder) {
    const pairs = [['Data', core.formatDate(data.date)], ['Horário', data.time], ['Local', data.place]];
    if (includeRecorder) pairs.push(['Responsável pelo registro', data.recorder]);
    if (includeRecorder && data.staff) pairs.push(['Servidores envolvidos', data.staff]);
    target.replaceChildren(...pairs.map(([label, value]) => {
      const div = make('div'); div.append(make('dt', label), make('dd', value)); return div;
    }));
  }
  function openReview() {
    const invalid = steps.map(invalidField);
    const first = invalid.findIndex(Boolean);
    if (first >= 0) return indicate(invalid[first], first);
    const data = getData();
    const narrative = core.narratives(data);
    if (snapshot && snapshot.original !== narrative.original &&
        revised.value !== snapshot.suggested &&
        !window.confirm('O relato do formulário mudou. Quer gerar uma nova revisão e substituir suas edições manuais deste texto?')) return;
    if (!snapshot || snapshot.original !== narrative.original) revised.value = narrative.suggested;
    snapshot = { data, ...narrative };
    steps.forEach(section => { section.hidden = true; });
    $('review').hidden = false; inReview = true;
    $('original').textContent = narrative.original;
    appendMeta($('review-meta'), data, true);
    $('review-students').replaceChildren(...data.students.map(s => make('li', s.name + ' · ' + s.classroom)));
    $('step-number').textContent = 'Revisão final';
    back.hidden = false;
    next.textContent = 'Confirmar e gerar PDF';
    message();
    $('review').querySelector('h2').focus();
  }
  function printDocument() {
    if (!approved) return;
    const { data, text } = approved;
    appendMeta($('print-meta'), data, false);
    $('print-students').replaceChildren(...data.students.map(s => {
      const tr = make('tr'); tr.append(make('td', s.name), make('td', s.classroom)); return tr;
    }));
    $('print-staff').textContent = data.staff ? 'Servidores envolvidos: ' + data.staff : '';
    $('print-staff').hidden = !data.staff;
    $('print-narrative').replaceChildren(...text.split(/\n{2,}/).map(p => make('p', p)));
    $('print-recorder').textContent = data.recorder;
    $('document').hidden = false;
    window.print();
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (inReview) {
      const text = core.approvedText(revised.value);
      if (!text) {
        message('Confira o relato: ele deve estar preenchido e sem marcações pendentes.');
        revised.focus();
        return;
      }
      approved = { data: snapshot.data, text };
      core.clearStage(storage);
      $('save-status').textContent = 'Ficha confirmada. Escolha a impressora ou “Salvar como PDF”.';
      next.hidden = true; printAgain.hidden = false;
      message();
      printDocument();
      return;
    }
    if (voice) {
      message('Pare ou cancele o ditado antes de continuar.');
      voiceButton.focus();
      return;
    }
    const invalid = invalidField(steps[step]);
    if (invalid) return indicate(invalid, step);
    if (step < 3) setStep(step + 1);
    else openReview();
  });
  form.addEventListener('input', () => {
    if (!inReview) rememberStage();
    else if (approved) {
      approved = null;
      $('document').hidden = true; next.hidden = false; printAgain.hidden = true;
      $('save-status').textContent = 'O relato mudou. Confirme novamente para imprimir.';
    }
  });
  back.addEventListener('click', () => {
    cancelSpeech();
    if (inReview) setStep(3);
    else if (step > 0) setStep(step - 1);
  });
  $('add-student').addEventListener('click', () => addStudent(true));
  printAgain.addEventListener('click', printDocument);
  $('clear').addEventListener('click', () => {
    if (!window.confirm('Descartar os dados que estão nesta ficha?')) return;
    cancelSpeech();
    form.reset(); snapshot = null; approved = null;
    $('document').hidden = true;
    for (const id of ['print-meta', 'print-students', 'print-narrative', 'print-recorder',
      'print-staff', 'review-meta', 'review-students', 'original']) $(id).replaceChildren();
    revised.value = '';
    list.replaceChildren(); addStudent();
    const cleared = core.clearStage(storage);
    $('save-status').textContent = cleared ? 'Ficha descartada.' : 'Ficha apagada da tela; não foi possível limpar a etapa salva.';
    setStep(0, true, false);
  });

  // The only activation path requires confirmed, installed on-device recognition.
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  const voiceStatus = $('voice-status');
  const shortcut = 'O preenchimento por teclado continua disponível.';
  function resetVoiceControls() {
    voiceButton.textContent = '🎙 Ditar';
    voiceButton.disabled = false; voiceCancel.hidden = true;
  }
  function cancelSpeech() {
    if (!voice) return;
    const active = voice; voice = null; active.partials.clear();
    try { active.recognition.abort(); } catch {}
    resetVoiceControls();
    voiceStatus.textContent = 'Ditado cancelado. O texto anterior não mudou.';
  }
  voiceCancel.addEventListener('click', cancelSpeech);
  voiceButton.addEventListener('click', () => {
    if (voice) {
      voiceButton.disabled = true;
      voiceStatus.textContent = 'Finalizando a transcrição no aparelho…';
      try { voice.recognition.stop(); } catch { cancelSpeech(); }
      return;
    }
    try {
      const recognition = core.localRecognizer(Recognition);
      const active = { recognition, partials: new Map(), error: false };
      voice = active;
      recognition.onstart = () => {
        if (voice !== active) return;
        voiceButton.textContent = 'Parar ditado'; voiceCancel.hidden = false;
        voiceStatus.textContent = 'Microfone ativo. Fale e depois toque em Parar ditado.';
      };
      recognition.onresult = (event) => {
        if (voice !== active || active.error) return;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          if (event.results[i].isFinal) active.partials.set(i, event.results[i][0].transcript.trim());
        }
      };
      recognition.onerror = () => {
        if (voice !== active) return;
        active.error = true;
        voice = null;
        active.partials.clear();
        resetVoiceControls();
        voiceStatus.textContent = 'Não foi possível usar o microfone localmente. ' + shortcut;
      };
      recognition.onend = () => {
        if (voice !== active) return;
        voice = null; resetVoiceControls();
        const spoken = [...active.partials.entries()].sort((a, b) => a[0] - b[0]).map(pair => pair[1]).filter(Boolean).join(' ');
        active.partials.clear();
        if (active.error) return;
        if (!spoken) { voiceStatus.textContent = 'Nenhuma fala transcrita. ' + shortcut; return; }
        const separator = factField.value && !/\s$/.test(factField.value) ? ' ' : '';
        if (factField.value.length + separator.length + spoken.length > factField.maxLength) {
          voiceStatus.textContent = 'O trecho não cabe no limite do campo. O texto já digitado foi mantido.';
          return;
        }
        factField.value += separator + spoken;
        factField.dispatchEvent(new Event('input', { bubbles: true }));
        voiceStatus.textContent = 'Transcrição adicionada. Confira e edite se precisar.';
        factField.focus();
      };
      voiceButton.textContent = 'Parar ditado';
      voiceCancel.hidden = false;
      voiceStatus.textContent = 'Aguardando o microfone…';
      recognition.start();
    } catch {
      voice = null; resetVoiceControls();
      voiceStatus.textContent = 'Não foi possível iniciar a transcrição local. ' + shortcut;
    }
  });
  core.hasLocalSpeech(Recognition).then(available => {
    voiceButton.hidden = !available;
    voiceStatus.textContent = available
      ? 'Ditado no aparelho, sem gravar áudio no CaseTrack.'
      : 'Ditado local indisponível ou pacote pt-BR não instalado. ' + shortcut;
  });

  // Only an integer in [1,4] is ever written. No field is autosaved.
  function resetFromNavigationCache() {
    cancelSpeech();
    form.reset(); snapshot = null; approved = null;
    revised.value = '';
    for (const id of ['print-meta', 'print-students', 'print-narrative', 'print-recorder',
      'print-staff', 'review-meta', 'review-students', 'original']) $(id).replaceChildren();
    list.replaceChildren(); addStudent();
    showStoredStage();
  }
  function showStoredStage() {
    setStep(0, false, false);
    const previous = core.readStage(storage);
    $('resume').hidden = previous === null;
    form.inert = previous !== null;
    if (previous === null) {
      $('save-status').textContent = 'Nenhum dado da ocorrência é salvo no aparelho.';
      return;
    }
    $('resume-text').textContent = 'Você parou em “' + core.STEPS[previous] + '”. A etapa foi lembrada, mas todos os campos precisam ser preenchidos novamente.';
    $('save-status').textContent = '';
  }
  $('resume-go').addEventListener('click', () => {
    const previous = core.readStage(storage);
    $('resume').hidden = true; form.inert = false;
    setStep(previous ?? 0, true, false);
    $('save-status').textContent = 'Etapa retomada. Os dados anteriores não foram salvos.';
  });
  $('resume-discard').addEventListener('click', () => {
    const cleared = core.clearStage(storage);
    $('resume').hidden = true; form.inert = false;
    $('save-status').textContent = cleared ? 'Etapa descartada.' : 'Não foi possível apagar a etapa salva.';
    steps[0].querySelector('h2').focus();
  });
  window.addEventListener('pagehide', resetFromNavigationCache);
  window.addEventListener('pageshow', event => { if (event.persisted) resetFromNavigationCache(); });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {
      // A loaded page still works when disconnected. Reopening offline requires a cache.
    });
  }
  // This module sends solely a selected synthetic ID, never a form value or free text.
  const geminiEndpoint = new URL('./api/gemini-homologacao', location.href);
  const gemPanel = $('gemini-panel');
  const gemRun = $('gemini-run');
  fetch(geminiEndpoint, {cache:'no-store'}).then(async response => {
    if (!response.ok) return;
    const settings = await response.json();
    if (settings.mode !== 'synthetic-only') return;
    gemPanel.hidden = false;
    gemRun.disabled = !settings.ready;
    if (!settings.ready) $('gemini-status').textContent = 'Gemini indisponível: falta configurar as credenciais de homologação.';
  }).catch(() => {});
  gemRun.addEventListener('click', async () => {
    gemRun.disabled = true;
    $('gemini-result').hidden = true;
    $('gemini-status').textContent = 'Solicitando a revisão do exemplo…';
    try {
      const response = await fetch(geminiEndpoint, {method:'POST', cache:'no-store',
        headers:{'content-type':'application/json'}, body:JSON.stringify({caseId:$('gemini-case').value}),
        signal:AbortSignal.timeout(26000)});
      const result = await response.json();
      if (!response.ok || result.source !== 'gemini' || result.mode !== 'synthetic-only') throw Error();
      $('gemini-original').textContent = result.original;
      $('gemini-revised').textContent = result.revised;
      $('gemini-result').hidden = false;
      $('gemini-status').textContent = 'Confira se a revisão manteve todos os fatos informados.';
    } catch {
      $('gemini-status').textContent = 'A revisão com Gemini falhou. Nenhum texto do formulário foi enviado.';
    } finally { gemRun.disabled = false; }
  });
  addStudent();
  showStoredStage();
})();
