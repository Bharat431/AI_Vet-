'use client';

import { useEffect, useMemo, useState } from 'react';

const TASKS = [
  { value: 'triage_notes', label: 'Triage notes (symptoms & red flags)' },
  { value: 'care_checklist', label: 'Care checklist (daily/follow-up)' },
  { value: 'prescription_explainer', label: 'Prescription explainer' },
];

export default function AIAssistantPage() {
  const [settings, setSettings] = useState({ active: { provider: 'mock', model: '' }, catalog: {}, providers: {}, lastRefreshedAt: null });
  const [provider, setProvider] = useState('mock');
  const [model, setModel] = useState('');
  const [task, setTask] = useState('triage_notes');
  const [pets, setPets] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState('');
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Hello. I can help organize symptom notes, create care checklists, and explain prescription instructions in plain language. I am a non-diagnostic assistant. If symptoms are severe or urgent, contact a veterinarian or emergency clinic.' },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadSettings() {
    const res = await fetch('/api/ai/settings', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setSettings(data);
    setProvider(data.active?.provider || data.selection?.provider || 'mock');
    setModel(data.active?.model || data.selection?.modelId || '');
    if (data.active?.task || data.selection?.task) setTask(data.active?.task || data.selection?.task);
  }

  async function loadContext() {
    try {
      const [pRes, rRes] = await Promise.all([
        fetch('/api/pets', { cache: 'no-store' }),
        fetch('/api/prescriptions', { cache: 'no-store' }),
      ]);
      const pData = pRes.ok ? await pRes.json() : { pets: [] };
      const rData = rRes.ok ? await rRes.json() : { prescriptions: [] };
      const petList = pData.pets || [];
      setPets(petList);
      setRecords(rData.prescriptions || []);
      const stored = typeof window !== 'undefined' ? localStorage.getItem('aivet_selected_pet_id') : '';
      const next = petList.find((p) => p.id === stored)?.id || petList[0]?.id || '';
      setSelectedPetId(next);
    } catch {
      // context is helpful but not required
    }
  }

  useEffect(() => { loadSettings(); loadContext(); }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (selectedPetId) localStorage.setItem('aivet_selected_pet_id', selectedPetId);
      else localStorage.removeItem('aivet_selected_pet_id');
    }
    // Reset selected record when pet changes if it doesn't belong to the pet.
    setSelectedRecordId((prev) => {
      if (!prev) return prev;
      const rec = records.find((r) => r.id === prev);
      if (!rec) return '';
      if (selectedPetId && rec.petId !== selectedPetId) return '';
      return prev;
    });
  }, [selectedPetId, records]);

  const modelsForProvider = useMemo(() => {
    const list = settings.catalog?.[provider] || [];
    return Array.isArray(list) ? list : [];
  }, [settings, provider]);

  const activePet = useMemo(() => pets.find((p) => p.id === selectedPetId) || null, [pets, selectedPetId]);
  const petRecords = useMemo(() => records.filter((r) => (selectedPetId ? r.petId === selectedPetId : true)).slice(0, 20), [records, selectedPetId]);
  const selectedRecord = useMemo(() => records.find((r) => r.id === selectedRecordId) || null, [records, selectedRecordId]);

  async function onProviderChange(nextProvider) {
    setProvider(nextProvider);
    const list = settings.catalog?.[nextProvider] || [];
    const nextModel = list[0]?.id || '';
    setModel(nextModel);
  }

  async function saveActiveConfig(next = {}) {
    const payload = {
      provider: next.provider ?? provider,
      modelId: next.modelId ?? next.model ?? model,
      task: next.task ?? task,
    };
    const res = await fetch('/api/models/selection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Failed to save AI settings.');
      return;
    }
    setNotice('Active model saved.');
    setTimeout(() => setNotice(''), 2500);
    await loadSettings();
  }

  async function refreshModels() {
    setRefreshing(true);
    setError('');
    try {
      const res = await fetch('/api/models/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'all' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to refresh models.');
        return;
      }
      const s = data.suggestions?.[task] || null;
      setSuggestion(s ? { task, suggestion: s } : null);
      setNotice('Model catalog refreshed.');
      setTimeout(() => setNotice(''), 2500);
      await loadSettings();
    } catch {
      setError('Network error while refreshing models.');
    } finally {
      setRefreshing(false);
    }
  }

  async function suggestModel() {
    setRefreshing(true);
    setError('');
    try {
      const res = await fetch('/api/models/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'all' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to get suggestion.');
        return;
      }
      const s = data.suggestions?.[task];
      if (s) {
        setSuggestion({ task, suggestion: s });
        setProvider(s.provider);
        setModel(s.modelId);
      }
      await loadSettings();
    } catch {
      setError('Network error while getting suggestion.');
    } finally {
      setRefreshing(false);
    }
  }

  function buildPetContext() {
    if (!activePet) return null;
    return {
      name: activePet.name,
      species: activePet.species,
      breed: activePet.breed,
      age: activePet.age,
      weight: activePet.weight,
      conditions: activePet.allergies,
      notes: activePet.notes,
    };
  }

  async function sendMessage(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setError('');
    setSending(true);

    const nextMessages = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.filter((m) => m.role === 'user' || m.role === 'assistant'),
          task,
          provider,
          model,
          petContext: buildPetContext(),
          recordContext: selectedRecord || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const retry = data.retryAfterSec ? ` Retry in about ${data.retryAfterSec}s.` : '';
        const msg = (data.error || 'AI request failed.') + retry;
        setError(msg);
        setMessages((prev) => [...prev, { role: 'assistant', content: `I couldn't complete that request. ${msg}${data.code === 'rate_limited' ? ' You can also switch provider/model.' : ''}` }]);
        return;
      }
      const source = data.meta?.source;
      const sourceNote = source && source !== 'live_api'
        ? `\n\n(Source: ${source}${data.meta?.status ? `, HTTP ${data.meta.status}` : ''}. ${data.meta?.disclaimer || 'Non-diagnostic guidance only.'})`
        : '';
      setMessages((prev) => [...prev, { role: 'assistant', content: (data.reply?.content || 'No response.') + sourceNote }]);
    } catch {
      setError('Network error. Please try again.');
      setMessages((prev) => [...prev, { role: 'assistant', content: 'Network error. Please try again.' }]);
    } finally {
      setSending(false);
    }
  }

  function applySuggestion() {
    if (!suggestion?.suggestion) return;
    setProvider(suggestion.suggestion.provider);
    setModel(suggestion.suggestion.modelId || suggestion.suggestion.id);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <p style={{ color: 'var(--accent-text)', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>Care guidance</p>
          <h1 className="page-title">AI Assistant</h1>
          <p className="page-subtitle">Non-diagnostic guidance for pet owners. For urgent symptoms, contact a veterinarian or emergency clinic.</p>
        </div>
        <div className="row">
          <button className="btn btn-secondary" onClick={refreshModels} disabled={refreshing}>
            {refreshing ? 'Refreshing...' : 'Refresh models'}
          </button>
          <button className="btn btn-primary" onClick={() => saveActiveConfig()} disabled={refreshing}>
            Save active model
          </button>
        </div>
      </div>

      <div className="chat-layout">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Model & context</h2>
          </div>
          <div className="card-body">
            <div className="form-group">
              <label htmlFor="task">Task</label>
              <select id="task" value={task} onChange={(e) => setTask(e.target.value)}>
                {TASKS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <div className="help-text">Used to tailor the prompt and model suggestion.</div>
            </div>

            <div className="form-group">
              <label htmlFor="provider">Provider</label>
              <select id="provider" value={provider} onChange={(e) => onProviderChange(e.target.value)}>
                <option value="nvidia">NVIDIA NIM (build.nvidia)</option>
                <option value="openrouter">OpenRouter</option>
                <option value="openai">OpenAI (optional fallback)</option>
                <option value="mock">Mock (local demo)</option>
              </select>
              <div className="help-text">
                Status: {settings.providers?.[provider]?.configured ? 'configured' : 'not configured (fallback/mock will be used)'}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="model">Model</label>
              <select id="model" value={model} onChange={(e) => setModel(e.target.value)}>
                <option value="">Select a model</option>
                {modelsForProvider.map((m) => (
                  <option key={`${provider}-${m.id}`} value={m.id}>{m.name || m.id}</option>
                ))}
              </select>
              <div className="help-text">
                {modelsForProvider.length === 0 ? 'No cached models. Use “Refresh models” (NVIDIA shows a curated catalog when unconfigured).' : `${modelsForProvider.length} model(s) cached.`}
              </div>
            </div>

            <div className="row" style={{ marginBottom: 14 }}>
              <button className="btn btn-secondary btn-sm" onClick={suggestModel} disabled={refreshing}>Suggest model for task</button>
              {suggestion?.suggestion ? (
                <button className="btn btn-ghost btn-sm" onClick={applySuggestion}>Apply suggestion</button>
              ) : null}
            </div>

            {suggestion?.suggestion && (
              <div className="notice" style={{ marginBottom: 14 }}>
                <div style={{ color: 'var(--text)', fontWeight: 600, marginBottom: 4 }}>Suggested: {suggestion.suggestion.name}</div>
                <div className="small muted" style={{ marginBottom: 6 }}>{suggestion.suggestion.provider} / <span className="mono">{suggestion.suggestion.modelId || suggestion.suggestion.id}</span></div>
                <div className="small">{suggestion.suggestion.reason}</div>
              </div>
            )}

            <div className="divider" />

            <div className="form-group">
              <label htmlFor="petContext">Active pet context</label>
              <select id="petContext" value={selectedPetId} onChange={(e) => setSelectedPetId(e.target.value)}>
                <option value="">No pet selected</option>
                {pets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <div className="help-text">
                {activePet ? `${activePet.species || 'Pet'}${activePet.breed ? ` · ${activePet.breed}` : ''}${activePet.age !== '' && activePet.age !== undefined ? ` · ${activePet.age} yr` : ''}${activePet.weight !== '' && activePet.weight !== undefined ? ` · ${activePet.weight} kg` : ''}` : 'Select a pet to include context in AI requests.'}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="recordContext">Prescription/history context (optional)</label>
              <select id="recordContext" value={selectedRecordId} onChange={(e) => setSelectedRecordId(e.target.value)}>
                <option value="">No record selected</option>
                {petRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {(r.petName || 'Pet')} - {(r.medication || (r.entryType === 'visit' ? 'Visit record' : 'Prescription'))}
                  </option>
                ))}
              </select>
              <div className="help-text">Helpful for prescription explanations or follow-up care questions.</div>
            </div>

            {selectedRecord && (
              <div className="notice" style={{ marginBottom: 14 }}>
                <div style={{ color: 'var(--text)', fontWeight: 600, marginBottom: 4 }}>Selected record</div>
                <div className="small muted">
                  {selectedRecord.medication || (selectedRecord.entryType === 'visit' ? 'Visit record' : 'Prescription')}
                  {selectedRecord.dosage ? ` · ${selectedRecord.dosage}` : ''}
                  {selectedRecord.schedule ? ` · ${selectedRecord.schedule}` : ''}
                </div>
              </div>
            )}

            <div className="small muted">
              <div><strong style={{ color: 'var(--text-muted)' }}>Active:</strong> {settings.active?.provider || '—'} / <span className="mono">{settings.active?.model || '(provider default)'}</span></div>
              <div style={{ marginTop: 6 }}><strong style={{ color: 'var(--text-muted)' }}>Task:</strong> {settings.active?.task || task}</div>
              <div style={{ marginTop: 6 }}><strong style={{ color: 'var(--text-muted)' }}>Last refreshed:</strong> {settings.lastRefreshedAt ? new Date(settings.lastRefreshedAt).toLocaleString() : 'never'}</div>
            </div>

            {notice ? <div className="notice notice-accent" style={{ marginTop: 14 }}>{notice}</div> : null}
            {error ? <div className="error-text" style={{ marginTop: 14 }} role="alert">{error}</div> : null}
          </div>
        </div>

        <div className="card chat-panel">
          <div className="card-header">
            <h2 className="card-title">Conversation</h2>
            <span className="badge badge-accent">{TASKS.find((t) => t.value === task)?.label || task}</span>
          </div>

          <div className="chat-messages" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role === 'user' ? 'msg-user' : 'msg-assistant'}`}>
                <div className="msg-meta">{m.role === 'user' ? 'You' : 'Assistant'}</div>
                <div>{m.content}</div>
              </div>
            ))}
            {sending && (
              <div className="msg msg-assistant">
                <div className="msg-meta">Assistant</div>
                <div className="muted">Thinking...</div>
              </div>
            )}
          </div>

          <form className="chat-composer" onSubmit={sendMessage}>
            <div className="chat-input-wrap">
              <label htmlFor="chat-input" style={{ position: 'absolute', left: '-9999px' }}>Message</label>
              <textarea
                id="chat-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe symptoms, ask about a prescription, or request a care checklist..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(e);
                  }
                }}
              />
              <div className="help-text">Press Enter to send, Shift+Enter for a new line. Responses are non-diagnostic; for emergencies contact a vet immediately.</div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
