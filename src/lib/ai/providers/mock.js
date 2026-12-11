/**
 * Mock provider so the app works locally with no API keys.
 * It returns safe, clearly-labeled demo guidance (not a diagnosis).
 */

function lastUserMessage(messages = []) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') return messages[i].content || '';
  }
  return '';
}

function pickTaskHint(text) {
  const t = String(text).toLowerCase();
  if (/(vomit|diarrhea|letharg|limp|cough|blood|seizure|pain|swollen|not eating|emergency|red flag)/.test(t)) {
    return 'triage_notes';
  }
  if (/(prescription|dose|dosage|medication|medicine|pill|antibiotic|refill|schedule|label)/.test(t)) {
    return 'prescription_explainer';
  }
  if (/(care plan|diet|nutrition|weight|exercise|post-op|recovery|follow up|hydration|checklist)/.test(t)) {
    return 'care_checklist';
  }
  return 'triage_notes';
}

export async function listModels() {
  return {
    models: [
      { id: 'vet-mock-triage', name: 'Vet Mock (Triage Notes)', provider: 'mock', source: 'mock' },
      { id: 'vet-mock-care', name: 'Vet Mock (Care Checklist)', provider: 'mock', source: 'mock' },
      { id: 'vet-mock-prescription', name: 'Vet Mock (Prescription Explainer)', provider: 'mock', source: 'mock' },
    ],
    source: 'mock',
  };
}

export async function chat({ model = 'vet-mock-triage', messages = [], task = 'triage_notes' }) {
  const question = lastUserMessage(messages);
  const inferred = task || pickTaskHint(question);

  const templates = {
    triage_notes: [
      'Triage notes (demo, non-diagnostic):',
      '',
      'Summary:',
      `- Owner report: "${question.slice(0, 220)}${question.length > 220 ? '…' : ''}"`,
      '',
      'Observed signs to organize (fill in what applies):',
      '- What started, when it started, and whether it is getting better/worse',
      '- Eating/drinking, energy level, vomiting/diarrhea, urination/defecation changes',
      '- Breathing changes, pain signs, bleeding, or exposure to toxins/foreign objects',
      '',
      'Red flags (contact a vet/emergency clinic now):',
      '- Trouble breathing, collapse, seizures, uncontrolled bleeding, severe pain, or suspected poisoning',
      '',
      'What to do now (general):',
      '- Keep your pet calm and safe; limit activity.',
      '- Note timing/frequency and take photos/videos if safe to do so.',
      '- Have medication list, weight, and recent history ready for the clinic.',
      '',
      'Question for you: What species/breed, age, and weight is your pet, and when did the symptoms start?',
      '',
      'This is a demo AI response, not a diagnosis.',
    ].join('\n'),
    care_checklist: [
      'Care checklist (demo, non-diagnostic):',
      '',
      'Daily care:',
      '- [ ] Keep a simple log (appetite, energy, bathroom habits, symptoms).',
      '- [ ] Provide a calm, comfortable resting area.',
      '',
      'Feeding & hydration:',
      '- [ ] Offer fresh water and monitor intake.',
      '- [ ] Follow your vet\'s feeding instructions; avoid sudden diet changes.',
      '',
      'Medications/supplies (if prescribed):',
      '- [ ] Give only as prescribed by your veterinarian.',
      '- [ ] Track doses given and any side effects.',
      '',
      'Monitoring:',
      '- [ ] Watch for worsening symptoms, pain, vomiting/diarrhea, or lethargy.',
      '',
      'When to contact the vet:',
      '- [ ] Symptoms worsen, new symptoms appear, or you cannot give prescribed meds.',
      '',
      'This is general guidance, not a substitute for veterinary care.',
    ].join('\n'),
    prescription_explainer: [
      'Prescription explainer (demo, non-diagnostic):',
      '',
      'Plain-language explanation:',
      '- I can help you understand the label schedule and common instructions.',
      '',
      'Schedule (example format):',
      '- Morning: [medication/dose per label]',
      '- Evening: [medication/dose per label]',
      '- Duration: [as prescribed]',
      '',
      'Safety reminders:',
      '- Do not start, stop, or change a dose without veterinary guidance.',
      '- If you miss a dose or notice side effects (vomiting, lethargy, swelling, rash), contact your vet.',
      '',
      'Questions to confirm with the prescribing vet:',
      '- Should this be given with food?',
      '- What side effects should prompt a call?',
      '- What should I do if a dose is missed?',
      '',
      'For medication-specific dosing or interactions, confirm with your prescribing clinic.',
    ].join('\n'),
  };

  return {
    content: templates[inferred] || templates.triage_notes,
    model,
    provider: 'mock',
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, mock: true },
    id: `mock_${Date.now()}`,
    source: 'mock',
  };
}
