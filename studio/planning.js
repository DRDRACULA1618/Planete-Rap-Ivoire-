'use strict';

window.StudioPlanning = (() => {
  let team;
  let view;
  let dragged;
  let requesting = false;
  const shownConflicts = new Set();
  let pendingConflicts = new Map();
  let retryReport;
  const dragType = 'application/x-planete-rap-studio';
  const clock = value => value.replace(':', ' h ');

  function el(tag, text, css) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (css) node.className = css;
    return node;
  }

  function button(text, action, css) {
    const node = el('button', text, css);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function notice(message) {
    document.getElementById('status').textContent = message;
  }

  function canOpen() {
    if (!team || requesting || document.querySelector('.plan-dialog[open]')) return false;
    if (view.busy?.()) {
      notice('Terminez la saisie de l’entrée avant de réorganiser les convocations.');
      return false;
    }
    return true;
  }

  function dialog(title, isAlert = false) {
    const node = el('dialog', undefined, 'plan-dialog' + (isAlert ? ' plan-alert' : ''));
    const heading = el('h2', title);
    heading.id = isAlert ? 'plan-alert-title' : 'plan-title';
    node.setAttribute('aria-labelledby', heading.id);
    if (isAlert) node.setAttribute('role', 'alertdialog');
    node.append(heading);
    node.addEventListener('cancel', event => {if (requesting) event.preventDefault();});
    node.addEventListener('close', () => node.remove(), {once:true});
    document.body.append(node);
    return node;
  }

  // Keep the proposed time in the underlying form so the team can correct it.
  function alertChoice(title, reasons, confirmLabel, backLabel = 'Corriger le créneau') {
    const modal = dialog(title, true);
    const list = el('ul', undefined, 'plan-reasons');
    list.id = 'plan-reasons';
    for (const reason of reasons) list.append(el('li', reason));
    modal.setAttribute('aria-describedby', list.id);
    const controls = el('div', undefined, 'plan-actions');
    const back = button(backLabel, () => modal.close());
    back.autofocus = true;
    controls.append(back);
    if (confirmLabel) controls.append(button(confirmLabel, () => modal.close('confirm'), 'plan-confirm'));
    modal.append(list, controls);
    return new Promise(resolve => {
      modal.addEventListener('close', () => resolve(modal.returnValue === 'confirm'), {once:true});
      modal.showModal();
    });
  }

  async function request(action) {
    requesting = true;
    try { return await action(); }
    finally { requesting = false; }
  }

  function caption(slot) {
    return slot.time ? clock(slot.time) + ' · ' + slot.label : slot.label;
  }

  function moveForm(context, target, dropping = false) {
    if (!canOpen()) return;
    const {date, artist, slot, program} = context;
    const day = program.days.find(entry => entry.date === date);
    const previous = program.assignments?.[date]?.[artist] || null;
    const modal = dialog('Déplacer ' + artist);
    modal.append(el('p', day.label + ' · Heure de Paris', 'plan-date'));
    const form = el('form', undefined, 'plan-form');
    const destination = el('select');
    for (const entry of day.slots) {
      const option = el('option', caption(entry));
      option.value = entry.id;
      destination.append(option);
    }
    if (previous) {
      const auto = el('option', 'Revenir à la convocation automatique');
      auto.value = '';
      destination.append(auto);
    }
    destination.value = target.id;
    const slotLabel = el('label', 'Créneau de destination');
    slotLabel.append(destination);
    const timeLabel = el('label', 'Heure individuelle (facultative)');
    const time = el('input');
    time.type = 'time';
    const hint = el('small');
    timeLabel.append(time, hint);
    function selectTime() {
      const selected = day.slots.find(entry => entry.id === destination.value);
      timeLabel.hidden = !selected;
      time.value = selected?.id === slot.id ? (previous?.time || '') : '';
      hint.textContent = selected?.time ? 'Par défaut, convocation à ' + clock(selected.time) + '.' :
        'Sans heure individuelle, la convocation reste à confirmer.';
    }
    destination.addEventListener('change', selectTime);
    selectTime();
    if (dropping) time.value = '';
    const actions = el('div', undefined, 'plan-actions');
    const cancel = button('Annuler', () => modal.close());
    const submit = el('button', 'Enregistrer', 'primary');
    submit.type = 'submit';
    actions.append(cancel, submit);
    const status = el('p', undefined, 'plan-status');
    status.setAttribute('role','status');
    form.append(slotLabel, timeLabel, status, actions);
    modal.append(form);
    let reload = false;
    modal.addEventListener('close', () => {if (reload) view.reload();});
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const slotId = destination.value;
      const requestedTime = slotId ? time.value : '';
      const fields = [destination, time, submit, cancel];
      for (const field of fields) field.disabled = true;
      let closed = false;
      let data;
      try {
        status.textContent = 'Vérification du planning…';
        let issues = await request(() => team.assessMove(date, artist, slotId, requestedTime));
        while (true) {
          if (issues.errors.length) {
            await alertChoice('Déplacement impossible', issues.errors.concat(issues.warnings));
            break;
          }
          if (issues.warnings.length && !await alertChoice('Horaire à vérifier', issues.warnings, 'Confirmer cet horaire')) break;
          status.textContent = 'Enregistrement…';
          try {
            data = await request(() => team.moveArtist(date, artist, slotId, requestedTime, previous, issues.warnings.slice()));
            break;
          } catch (error) {
            // Another team member may have changed the radio programme since validation.
            if (error?.code !== 'studio-conflict' || !error.issues ||
                !error.issues.errors.length && !error.issues.warnings.length) throw error;
            issues = error.issues;
          }
        }
        if (data) {
          modal.close();
          closed = true;
          view.accept(data);
          const focus = Array.from(document.querySelectorAll('button.plan-move')).find(btn =>
            btn.dataset.moveArtist === artist && btn.dataset.moveDate === date);
          if (focus) {focus.closest('details').open = true;focus.focus({preventScroll:true});}
          notice('Convocation de ' + artist + ' mise à jour.');
        }
      } catch (error) {
        if (error?.code === 'schedule-conflict') {
          reload = true;
          await alertChoice('La convocation a changé', ['Un membre de l’équipe vient de la modifier. Rechargez la convocation avant de la déplacer.'], null, 'Recharger');
          modal.close();
          closed = true;
        } else {
          status.textContent = 'Vérification ou enregistrement impossible. Réessayez.';
        }
      } finally {
        if (!closed) {
          if (!status.textContent.endsWith('Réessayez.')) status.textContent = '';
          for (const field of fields) field.disabled = false;
          destination.focus();
        }
      }
    });
    modal.showModal();
    if (dropping) form.requestSubmit();
  }

  function row(node, context) {
    const {artist, date, slot, program} = context;
    const day = program.days.find(entry => entry.date === date);
    const move = button('Déplacer', () => moveForm(context, slot), 'plan-move');
    move.setAttribute('aria-label', 'Déplacer la convocation de ' + artist + ' · ' + day.label);
    move.dataset.moveArtist = artist;
    move.dataset.moveDate = date;
    node.append(move);
    node.draggable = true;
    node.addEventListener('dragstart', event => {
      if (!canOpen() || node.querySelector('form')) {event.preventDefault();return;}
      dragged = context;
      event.dataTransfer.setData(dragType, artist);
      event.dataTransfer.effectAllowed = 'move';
      node.classList.add('plan-dragging');
    });
    node.addEventListener('dragend', () => {
      dragged = null;
      node.classList.remove('plan-dragging');
      for (const box of document.querySelectorAll('.plan-over')) box.classList.remove('plan-over');
    });
  }

  function otherDay(source, destination) {
    if (!canOpen()) return;
    const {artist} = source;
    const {date, slot:target, program} = destination;
    const day = program.days.find(entry => entry.date === date);
    const current = day.slots.find(entry => entry.artists.includes(artist));
    if (!current) {
      notice('Aucune convocation trouvée pour ' + artist + ' le ' + day.label.toLowerCase() + '.');
      return;
    }
    const fromDay = source.program.days.find(entry => entry.date === source.date);
    const existingTime = current.callTimes?.[artist] || current.time;
    const modal = dialog('Modifier la convocation du ' + day.label.toLowerCase() + ' ?');
    modal.append(el('p', artist, 'plan-date'));
    const lines = el('div', undefined, 'plan-day-change');
    lines.append(el('p', 'Convocation actuelle · ' + caption({...current,time:existingTime})),
      el('p', 'Créneau proposé · ' + caption(target)),
      el('p', 'La convocation du ' + fromDay.label.toLowerCase() + ' reste prévue.'));
    const actions = el('div', undefined, 'plan-actions');
    const same = current.id === target.id && existingTime === target.time;
    const cancel = button('Annuler', () => modal.close());
    cancel.autofocus = true;
    actions.append(cancel, button(same ? 'Ajuster l’heure' : 'Vérifier ce créneau', () => {
      modal.close();
      moveForm({artist,date,slot:current,program}, target, !same);
    }, 'primary'));
    modal.append(lines,actions);
    modal.showModal();
  }

  function slot(node, context) {
    node.addEventListener('dragover', event => {
      if (!dragged || !event.dataTransfer.types.includes(dragType)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      node.classList.add('plan-over');
    });
    node.addEventListener('dragleave', event => {
      if (!node.contains(event.relatedTarget)) node.classList.remove('plan-over');
    });
    node.addEventListener('drop', event => {
      if (!dragged || !event.dataTransfer.types.includes(dragType)) return;
      event.preventDefault();
      node.classList.remove('plan-over');
      const source = dragged;
      dragged = null;
      if (source.date !== context.date) {
        otherDay(source, context);
      } else if (source.slot.id !== context.slot.id) {
        moveForm(source, context.slot, true);
      }
    });
  }

  function transferForm(previous) {
    if (!canOpen()) return;
    const modal = dialog('Temps de trajet entre Skyrock et le studio');
    const form = el('form', undefined, 'plan-form');
    const label = el('label', 'Marge de trajet (minutes)');
    const input = el('input');
    input.type = 'number';
    input.min = '0';
    input.max = '240';
    input.step = '1';
    input.required = true;
    input.value = previous;
    label.append(input);
    const feedback = el('p', undefined, 'plan-status');
    feedback.setAttribute('role','status');
    const actions = el('div', undefined, 'plan-actions');
    const cancel = button('Annuler', () => modal.close());
    const submit = el('button', 'Enregistrer', 'primary');
    submit.type = 'submit';
    actions.append(cancel,submit);
    form.append(label, feedback, actions);
    modal.append(form);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const value = input.valueAsNumber;
      if (!Number.isInteger(value) || value < 0 || value > 240) return;
      input.disabled = submit.disabled = cancel.disabled = true;
      try {
        const data = await request(() => team.saveTransferMinutes(value, previous));
        modal.close();
        view.accept(data);
        notice('Marge de trajet enregistrée pour toute l’équipe.');
      } catch (error) {
        if (error?.code === 'schedule-conflict') {
          await alertChoice('La marge de trajet a changé', ['Un membre de l’équipe vient de modifier la marge. Rechargez le programme pour voir sa valeur.'], null, 'Recharger');
          modal.close();
          view.reload();
        } else {
          input.disabled = submit.disabled = cancel.disabled = false;
          feedback.textContent = 'Enregistrement impossible. Réessayez.';
        }
      }
    });
    modal.showModal();
  }

  function config(container, program) {
    const value = program.transferMinutes ?? 45;
    container.replaceChildren(button('Marge de trajet · ' + value + ' min', () => transferForm(value)));
  }

  function showPendingConflicts() {
    clearTimeout(retryReport);
    if (!pendingConflicts.size || document.hidden) return;
    if (requesting || dragged || view?.busy?.() || document.querySelector('dialog[open]')) {
      retryReport = setTimeout(showPendingConflicts, 1500);
      return;
    }
    const reasons = [...pendingConflicts.values()];
    for (const key of pendingConflicts.keys()) shownConflicts.add(key);
    pendingConflicts.clear();
    alertChoice('Convocations incompatibles avec la radio', reasons, null, 'Fermer');
  }

  function reportConflicts(program) {
    if (!team) return;
    const current = new Map();
    for (const day of program.days) {
      for (const slot of day.slots) {
        for (const [artist, issues] of Object.entries(slot.issues || {})) {
          if (!issues.errors?.length) continue;
          const time = slot.callTimes?.[artist] || slot.time;
          const key = JSON.stringify([day.date, artist, time, issues.errors]);
          current.set(key, artist + ' · ' + day.label + (time ? ' à ' + clock(time) : '') + ' — ' + issues.errors.join(' '));
        }
      }
    }
    for (const key of shownConflicts) if (!current.has(key)) shownConflicts.delete(key);
    pendingConflicts = new Map([...current].filter(([key]) => !shownConflicts.has(key)));
    showPendingConflicts();
  }

  document.addEventListener('visibilitychange', showPendingConflicts);

  return {
    bind(adapter, callbacks) {team = adapter; view = callbacks;},
    isBusy:() => !!(requesting || dragged || document.querySelector('.plan-dialog[open]')),
    row, slot, config, reportConflicts
  };
})();
