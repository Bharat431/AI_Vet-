'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import AssistantComposer from '@/components/ai/AssistantComposer';

const TASKS = [
  { value: 'triage_notes', label: 'Triage notes (symptoms & red flags)' },
  { value: 'care_checklist', label: 'Care checklist (daily/follow-up)' },
  { value: 'prescription_explainer', label: 'Prescription explainer' },
];

const PROVIDER_LABELS = {
  openrouter: 'OpenRouter',
  nvidia: 'NVIDIA NIM',
  groq: 'Groq',
  openai: 'OpenAI',
};

const QUICK_PROMPTS = [
  { label: 'Pet & appointment summary', text: 'Tell me about my pet and include their complete profile, upcoming appointment date and time, and the owner name.' },
  { label: 'Organize symptoms', text: 'Help me organize these symptoms and list red-flag questions to ask my veterinarian. Include my pet details and next appointment date/time.' },
  { label: 'Explain prescription', text: 'Explain this prescription in plain language, including schedule and what to confirm with the vet.' },
  { label: 'Care checklist', text: 'Create a practical daily care checklist for my pet based on their profile and recent records.' },
];

const DISCLAIMER = 'This assistant provides general, non-diagnostic information for pet owners. It is not a substitute for a licensed veterinarian. If your pet may be in distress or symptoms are severe, sudden, or worsening, contact a veterinarian or an emergency animal clinic immediately.';

const GREETING = {
  role: 'assistant',
  content: 'Hello. I can help with pet care questions, appointment summaries, prescription explanations, and care checklists using your real pet records. I am a non-diagnostic assistant. If symptoms are severe or urgent, contact a veterinarian or emergency clinic.',
  ts: new Date().toISOString(),
};

function timeLabel(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function dateTimeLabel(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function petDetailLine(pet) {
  if (!pet) return 'No pet selected.';
  return [pet.name, pet.category || pet.species, pet.breed, pet.age !== '' && pet.age != null ? `${pet.age} yr` : '', pet.weight !== '' && pet.weight != null ? `${pet.weight} kg` : '']
    .filter(Boolean)
    .join(' · ');
}

function renderMarkdownInline(text, keyPrefix) {
  return String(text).split(/(\*\*[\s\S]+?\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    return part.replace(/\*\*/g, '');
  });
}

function AssistantMarkdown({ content }) {
  const blocks = [];
  let paragraph = [];
  let list = [];
  let listType = 'ul';

  function flushParagraph() {
    if (!paragraph.length) return;
    const text = paragraph.join(' ').trim();
    const standaloneBold = text.match(/^\*\*(.+)\*\*$/);
    blocks.push(
      standaloneBold
        ? <h3 key={`heading-${blocks.length}`}>{renderMarkdownInline(standaloneBold[1], `heading-${blocks.length}`)}</h3>
        : <p key={`paragraph-${blocks.length}`}>{renderMarkdownInline(text, `paragraph-${blocks.length}`)}</p>,
    );
    paragraph = [];
  }

  function flushList() {
    if (!list.length) return;
    const List = listType === 'ol' ? 'ol' : 'ul';
    const key = `list-${blocks.length}`;
    blocks.push(
      <List key={key}>
        {list.map((item, index) => <li key={`${key}-${index}`}>{renderMarkdownInline(item, `${key}-${index}`)}</li>)}
      </List>,
    );
    list = [];
  }

  String(content || '').split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(<h3 key={`heading-${blocks.length}`}>{renderMarkdownInline(heading[1], `heading-${blocks.length}`)}</h3>);
      return;
    }

    const item = trimmed.match(/^(?:[-*]\s+|\d+[.)]\s+)(.+)$/);
    if (item) {
      flushParagraph();
      const nextListType = /^\d+[.)]\s+/.test(trimmed) ? 'ol' : 'ul';
      if (list.length && nextListType !== listType) flushList();
      listType = nextListType;
      list.push(item[1]);
      return;
    }

    flushList();
    paragraph.push(trimmed);
  });
  flushParagraph();
  flushList();

  return <div className="assistant-markdown">{blocks}</div>;
}

export default function AIAssistantPage() {
  const [settings, setSettings] = useState({
    active: { provider: 'openrouter', model: '', task: 'triage_notes' },
    catalog: { nvidia: [], openrouter: [], groq: [], openai: [] },
    providers: {},
    lastRefreshedAt: null,
  });
  const [provider, setProvider] = useState('openrouter');
  const [model, setModel] = useState('');
  const [task, setTask] = useState('triage_notes');
  const [pets, setPets] = useState([]);
  const [records, setRecords] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [owner, setOwner] = useState(null);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState('');
  const [messages, setMessages] = useState([GREETING]);
  const [chatHistory, setChatHistory] = useState([]);
  const [activeChatId, setActiveChatId] = useState('');
  const [activeChatTitle, setActiveChatTitle] = useState('');
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyBusy, setHistoryBusy] = useState(false);
  const [contextQuery, setContextQuery] = useState('');
  const [selectedAppointmentId, setSelectedAppointmentId] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const messageFeedRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);
  const autoScrollInProgressRef = useRef(false);
  const previousFeedScrollTopRef = useRef(0);
  const [showScrollLatest, setShowScrollLatest] = useState(false);

  async function loadSettings() {
    const res = await fetch('/api/ai/settings', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setSettings(data);
    const nextProvider = data.active?.provider || data.selection?.provider || 'openrouter';
    setProvider(nextProvider === 'mock' ? 'openrouter' : nextProvider);
    const list = data.catalog?.[nextProvider] || [];
    setModel(data.active?.model || data.selection?.modelId || list[0]?.id || '');
    if (data.active?.task || data.selection?.task) setTask(data.active?.task || data.selection?.task);
  }

  async function loadContext() {
    try {
      const [pRes, rRes, aRes] = await Promise.all([
        fetch('/api/pets', { cache: 'no-store' }),
        fetch('/api/prescriptions', { cache: 'no-store' }),
        fetch('/api/appointments', { cache: 'no-store' }),
      ]);
      const pData = pRes.ok ? await pRes.json() : { pets: [] };
      const rData = rRes.ok ? await rRes.json() : { prescriptions: [] };
      const aData = aRes.ok ? await aRes.json() : { appointments: [] };
      const petList = pData.pets || [];
      setPets(petList);
      setOwner(pData.owner || null);
      setRecords(rData.prescriptions || []);
      setAppointments(aData.appointments || []);
      const stored = typeof window !== 'undefined' ? localStorage.getItem('aivet_selected_pet_id') : '';
      setSelectedPetId(petList.find((p) => p.id === stored)?.id || petList[0]?.id || '');
    } catch {
      setError('Could not load live pet context. Please refresh the page.');
    }
  }

  async function loadChats() {
    try {
      const res = await fetch('/api/ai/chats', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/login';
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not load chat history.');
        return;
      }
      setChatHistory(Array.isArray(data.chats) ? data.chats : []);
    } catch {
      setError('Network error while loading chat history.');
    }
  }

  useEffect(() => { loadSettings(); loadContext(); loadChats(); }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (selectedPetId) localStorage.setItem('aivet_selected_pet_id', selectedPetId);
      else localStorage.removeItem('aivet_selected_pet_id');
    }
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
  const petAppointments = useMemo(() => appointments.filter((a) => (activePet ? a.petId === activePet.id : true)), [appointments, activePet]);
  const contextSearch = contextQuery.trim().toLowerCase();
  const contextPets = useMemo(() => pets.filter((pet) => {
    if (!contextSearch) return true;
    const petText = `${pet.name || ''} ${pet.category || ''} ${pet.species || ''} ${pet.breed || ''}`;
    const appointmentText = appointments
      .filter((appointment) => appointment.petId === pet.id)
      .map((appointment) => `${appointment.date || ''} ${appointment.time || ''} ${appointment.reason || ''} ${appointment.clinic || ''} ${appointment.status || ''}`)
      .join(' ');
    return `${petText} ${appointmentText}`.toLowerCase().includes(contextSearch);
  }), [pets, appointments, contextSearch]);
  const contextRecords = useMemo(() => petRecords.filter((record) => (
    !contextSearch || `${record.petName || ''} ${record.medication || ''} ${record.entryType || ''} ${record.dosage || ''} ${record.schedule || ''} ${record.clinic || ''} ${record.date || ''}`
      .toLowerCase().includes(contextSearch)
  )), [petRecords, contextSearch]);
  const contextAppointments = useMemo(() => appointments.filter((appointment) => {
    if (!contextSearch && selectedPetId && appointment.petId !== selectedPetId) return false;
    if (!contextSearch) return true;
    return `${appointment.petName || ''} ${appointment.date || ''} ${appointment.time || ''} ${appointment.reason || ''} ${appointment.clinic || ''} ${appointment.status || ''}`
      .toLowerCase().includes(contextSearch);
  }), [appointments, contextSearch, selectedPetId]);
  const selectedAppointment = useMemo(
    () => appointments.find((appointment) => appointment.id === selectedAppointmentId) || null,
    [appointments, selectedAppointmentId],
  );
  const filteredHistory = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    if (!query) return chatHistory;
    return chatHistory.filter((chat) => `${chat.title} ${chat.preview}`.toLowerCase().includes(query));
  }, [chatHistory, historyQuery]);
  const configured = Boolean(settings.providers?.[provider]?.configured);

  useEffect(() => {
    const feed = messageFeedRef.current;
    if (!feed || !shouldAutoScrollRef.current) return undefined;
    autoScrollInProgressRef.current = true;
    const frame = window.requestAnimationFrame(() => {
      feed.scrollTo({ top: feed.scrollHeight, behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [messages, sending]);

  function onMessageFeedScroll() {
    const feed = messageFeedRef.current;
    if (!feed) return;
    const nearBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
    const scrollingUp = feed.scrollTop < previousFeedScrollTopRef.current;
    previousFeedScrollTopRef.current = feed.scrollTop;
    if (autoScrollInProgressRef.current && scrollingUp && !nearBottom) {
      autoScrollInProgressRef.current = false;
      shouldAutoScrollRef.current = false;
      setShowScrollLatest(true);
      return;
    }
    if (nearBottom) {
      autoScrollInProgressRef.current = false;
      shouldAutoScrollRef.current = true;
      setShowScrollLatest(false);
    } else if (!autoScrollInProgressRef.current) {
      shouldAutoScrollRef.current = false;
      setShowScrollLatest(true);
    }
  }

  function scrollToLatest() {
    shouldAutoScrollRef.current = true;
    autoScrollInProgressRef.current = true;
    messageFeedRef.current?.scrollTo({ top: messageFeedRef.current.scrollHeight, behavior: 'smooth' });
  }

  function onProviderChange(nextProvider) {
    setProvider(nextProvider);
    const list = settings.catalog?.[nextProvider] || [];
    setModel(list[0]?.id || '');
    setSuggestion(null);
    setError('');
  }

  async function saveActiveConfig(next = {}) {
    const nextProvider = next.provider ?? provider;
    const nextModel = next.modelId ?? next.model ?? model;
    if (!nextModel) {
      setError('Choose a model before saving.');
      return;
    }
    setError('');
    const res = await fetch('/api/models/selection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: nextProvider, modelId: nextModel, task: next.task ?? task }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Failed to save AI settings.');
      return;
    }
    setNotice(`Active model saved: ${PROVIDER_LABELS[nextProvider] || nextProvider} / ${nextModel}`);
    setTimeout(() => setNotice(''), 3000);
    await loadSettings();
  }

  async function refreshModels(targetProvider = 'all') {
    setRefreshing(true);
    setError('');
    try {
      const res = await fetch('/api/models/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: targetProvider }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setError(data.error || 'Failed to refresh models.');
        return;
      }
      setNotice(`Models refreshed${data.catalogMeta ? ' from live provider APIs' : ''}.`);
      setTimeout(() => setNotice(''), 3000);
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
      const res = await fetch('/api/models/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, provider }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Failed to get suggestion.');
        return;
      }
      const suggested = data.suggestion || data;
      if (suggested?.modelId) {
        setSuggestion({ task: data.task || task, suggestion: suggested });
        setProvider(suggested.provider || provider);
        setModel(suggested.modelId);
      }
    } catch {
      setError('Network error while getting suggestion.');
    } finally {
      setRefreshing(false);
    }
  }

  function applySuggestion() {
    const suggested = suggestion?.suggestion;
    if (!suggested?.modelId) return;
    setProvider(suggested.provider || provider);
    setModel(suggested.modelId);
    saveActiveConfig({ provider: suggested.provider || provider, modelId: suggested.modelId, task: suggestion.task || task });
  }

  function startNewChat() {
    if (sending) return;
    shouldAutoScrollRef.current = true;
    setShowScrollLatest(false);
    setActiveChatId('');
    setActiveChatTitle('');
    setMessages([GREETING]);
    setHistoryQuery('');
    setSuggestion(null);
    setError('');
    setNotice('');
  }

  async function persistChat(conversation, meta = {}, chatId = activeChatId) {
    const isNew = !chatId;
    const url = isNew
      ? '/api/ai/chats'
      : `/api/ai/chats/${encodeURIComponent(chatId)}`;
    const messagesToSave = conversation.filter((m) => m !== GREETING);
    const res = await fetch(url, {
      method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: messagesToSave,
        provider: meta.provider || provider,
        model: meta.model || model,
        task,
        selectedPetId,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Failed to save chat history.');
    if (data.chat?.id) {
      setActiveChatId(data.chat.id);
      setActiveChatTitle(data.chat.title || 'Saved chat');
    }
    await loadChats();
    return data.chat?.id || chatId;
  }

  async function openChat(id) {
    if (sending || historyBusy) return;
    setHistoryBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/ai/chats/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not open chat.');
        return;
      }
      const chat = data.chat || {};
      shouldAutoScrollRef.current = true;
      setShowScrollLatest(false);
      setMessages(Array.isArray(chat.messages) && chat.messages.length ? chat.messages : [GREETING]);
      setActiveChatId(chat.id || id);
      setActiveChatTitle(chat.title || 'Saved chat');
      if (chat.provider) setProvider(chat.provider);
      if (chat.model !== undefined) setModel(chat.model || '');
      if (chat.task) setTask(chat.task);
      if (chat.selectedPetId !== undefined) {
        setSelectedPetId(pets.find((p) => p.id === chat.selectedPetId)?.id || '');
      }
    } catch {
      setError('Network error while opening chat.');
    } finally {
      setHistoryBusy(false);
    }
  }

  async function deleteChat(id) {
    if (sending || historyBusy) return;
    if (!window.confirm('Delete this chat from history? This cannot be undone.')) return;
    setHistoryBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/ai/chats/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not delete chat.');
        return;
      }
      if (activeChatId === id) startNewChat();
      await loadChats();
      setNotice('Chat deleted from history.');
      setTimeout(() => setNotice(''), 3000);
    } catch {
      setError('Network error while deleting chat.');
    } finally {
      setHistoryBusy(false);
    }
  }

  async function sendMessage(message) {
    const text = String(message || '').trim();
    if (!text || sending) return;
    setError('');
    setNotice('');
    shouldAutoScrollRef.current = true;
    setSending(true);
    const nextMessages = [...messages, { role: 'user', content: text, ts: new Date().toISOString() }];
    setMessages(nextMessages);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.filter((m) => m.role === 'user' || m.role === 'assistant'),
          task,
          provider,
          model,
          selectedPetId,
          recordContext: selectedRecord || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const retry = data.retryAfterSec ? ` Retry in about ${data.retryAfterSec}s.` : '';
        setError((data.error || 'AI request failed.') + retry);
        setMessages((prev) => prev.slice(0, -1));
        return;
      }

      const assistantMessage = {
        role: 'assistant',
        content: data.reply?.content || 'No response.',
        ts: new Date().toISOString(),
        meta: { provider: data.meta?.provider, model: data.meta?.model, source: data.meta?.source },
      };
      const conversation = [...nextMessages, assistantMessage];
      setMessages(conversation);

      // Every successful exchange is saved to the signed-in owner's chat history.
      try {
        await persistChat(conversation, data.meta || {});
      } catch (saveErr) {
        setError(`Reply received, but chat history was not saved: ${saveErr.message}`);
      }
    } catch {
      setMessages((prev) => prev.slice(0, -1));
      setError('Network error. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const pillLabel = `${PROVIDER_LABELS[provider] || provider} / ${model || 'default'}`;

  return (
    <div className="assistant-page">
      <header className="assistant-header">
        <div>
          <p className="eyebrow">Care guidance workspace</p>
          <h1 className="page-title">AI Assistant</h1>
          <p className="page-subtitle">Non-diagnostic guidance grounded in your live pet records, appointments, and prescriptions.</p>
        </div>
        <div className="assistant-header-actions">
          <span className={`provider-pill ${configured ? 'is-configured' : ''}`} title={configured ? 'Provider API key configured' : 'Provider API key missing'}>
            <span className="pill-dot" />
            <span className="mono">{pillLabel}</span>
          </span>
          <button className="btn btn-secondary btn-sm" onClick={() => refreshModels('all')} disabled={refreshing}>
            {refreshing ? 'Refreshing...' : 'Refresh models'}
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => saveActiveConfig()} disabled={refreshing || !model}>
            Save active model
          </button>
        </div>
      </header>

      {notice ? <div className="notice notice-accent" role="status" style={{ marginBottom: 14 }}>{notice}</div> : null}
      {error ? <div className="alert alert-error" role="alert" style={{ marginBottom: 14 }}>{error}</div> : null}

      <div className="assistant-workspace has-history">
        <aside className="chat-history card">
          <div className="card-header">
            <h2 className="card-title">Chat history</h2>
            <span className="badge badge-muted">{chatHistory.length}</span>
          </div>
          <div className="chat-history-body">
            <button className="btn btn-primary btn-sm chat-history-new" onClick={startNewChat} disabled={sending}>
              + New chat
            </button>
            <input
              className="history-search"
              type="search"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Search saved chats"
              aria-label="Search saved chats"
              disabled={historyBusy}
            />
            <div className="chat-history-list">
              {filteredHistory.length === 0 ? (
                <div className="chat-history-empty">
                  <div className="history-empty-title">{historyQuery ? 'No matching chats' : 'No saved chats yet'}</div>
                  <div className="small muted">
                    {historyQuery ? 'Try a different search.' : 'Send a message to save this conversation.'}
                  </div>
                </div>
              ) : filteredHistory.map((chat) => (
                <div key={chat.id} className={`history-item ${activeChatId === chat.id ? 'is-active' : ''}`}>
                  <button
                    className="history-open"
                    onClick={() => openChat(chat.id)}
                    disabled={historyBusy || sending}
                  >
                    <span className="history-title">{chat.title || 'Saved chat'}</span>
                    <span className="history-preview">{chat.preview || 'Saved conversation'}</span>
                    <span className="history-meta">
                      {dateTimeLabel(chat.updatedAt)}
                      {chat.model ? ` · ${chat.model}` : ''}
                    </span>
                  </button>
                  <button
                    className="history-delete"
                    onClick={() => deleteChat(chat.id)}
                    disabled={historyBusy || sending}
                    title="Delete chat"
                    aria-label={`Delete chat: ${chat.title || 'Saved chat'}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <aside className="assistant-rail card">
          <div className="card-header">
            <h2 className="card-title">Model &amp; context</h2>
            <span className="badge badge-muted">Setup</span>
          </div>
          <div className="card-body assistant-rail-body">
            <div className="form-group">
              <label htmlFor="task">Task</label>
              <select id="task" value={task} onChange={(e) => setTask(e.target.value)}>
                {TASKS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <div className="help-text">Tailors the prompt and the model recommendation.</div>
            </div>

            <div className="form-group">
              <label htmlFor="provider">Provider</label>
              <select id="provider" value={provider} onChange={(e) => onProviderChange(e.target.value)}>
                <option value="openrouter">OpenRouter</option>
                <option value="nvidia">NVIDIA NIM (build.nvidia)</option>
                <option value="groq">Groq (optional)</option>
                <option value="openai">OpenAI (optional)</option>
              </select>
              <div className="help-text spread">
                <span>API key</span>
                <span className={configured ? 'status-configured' : 'status-missing'}>
                  {configured ? 'Configured' : 'Missing API key'}
                </span>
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
                {modelsForProvider.length === 0
                  ? 'No models cached yet. Use Refresh models to fetch live plus verified models.'
                  : `${modelsForProvider.length} model(s) available.`}
              </div>
            </div>

            <div className="rail-actions">
              <button className="btn btn-secondary btn-sm" onClick={suggestModel} disabled={refreshing}>Suggest model for task</button>
              {suggestion?.suggestion?.modelId ? (
                <button className="btn btn-ghost btn-sm" onClick={applySuggestion}>Apply &amp; save</button>
              ) : null}
            </div>

            {suggestion?.suggestion ? (
              <div className="suggestion-card">
                <div className="suggestion-title">{suggestion.suggestion.name || suggestion.suggestion.modelId}</div>
                <div className="small muted mono">{suggestion.suggestion.provider} / {suggestion.suggestion.modelId}</div>
                <div className="small">{suggestion.suggestion.reason}</div>
              </div>
            ) : null}

            <div className="divider" />

            <div className="form-group">
              <label htmlFor="contextSearch">Search pets, medications, or appointments</label>
              <input
                id="contextSearch"
                className="assistant-context-search"
                type="search"
                value={contextQuery}
                onChange={(e) => setContextQuery(e.target.value)}
                placeholder="Pet, species, medication, clinic, date..."
                aria-label="Search pet, prescription, and appointment context"
              />
              <label htmlFor="petContext">Active pet context</label>
              <select id="petContext" value={selectedPetId} onChange={(e) => setSelectedPetId(e.target.value)}>
                <option value="">No pet selected</option>
                {selectedPetId && !contextPets.some((pet) => pet.id === selectedPetId) && activePet ? (
                  <option value={activePet.id}>{activePet.name} (current)</option>
                ) : null}
                {contextPets.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.category || p.species || 'Pet'}</option>)}
              </select>
              <div className="context-preview">
                <div className="context-preview-title">{petDetailLine(activePet)}</div>
                {activePet ? (
                  <>
                    <div className="small muted">Owner: {activePet.ownerName || owner?.name || '—'}</div>
                    <div className="small muted">Allergies: {activePet.allergies || 'None noted'}</div>
                    <div className="small muted">Notes: {activePet.notes || 'None'}</div>
                    <div className="small muted">
                      Appointments: {petAppointments.length
                        ? petAppointments.slice(0, 3).map((a) => `${a.date || 'N/A'} ${a.time || ''} (${a.status || 'Scheduled'})`).join('; ')
                        : 'None recorded'}
                    </div>
                  </>
                ) : (
                  <div className="small muted">Select a pet to focus answers on its profile and visits.</div>
                )}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="appointmentContext">Appointment context</label>
              <select
                id="appointmentContext"
                value={selectedAppointmentId}
                onChange={(e) => {
                  const appointment = appointments.find((item) => item.id === e.target.value);
                  setSelectedAppointmentId(e.target.value);
                  if (appointment?.petId) setSelectedPetId(appointment.petId);
                }}
              >
                <option value="">No appointment selected</option>
                {contextAppointments.map((appointment) => (
                  <option key={appointment.id} value={appointment.id}>
                    {appointment.petName || 'Pet'} · {appointment.date || 'Date TBD'} {appointment.time || ''} · {appointment.reason || appointment.clinic || 'Visit'}
                  </option>
                ))}
              </select>
              <div className="help-text">
                {selectedAppointment
                  ? `${selectedAppointment.status || 'Scheduled'} · ${selectedAppointment.clinic || 'No clinic listed'}`
                  : 'Selecting an appointment focuses context on its pet.'}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="recordContext">Prescription / history context</label>
              <select id="recordContext" value={selectedRecordId} onChange={(e) => setSelectedRecordId(e.target.value)}>
                <option value="">No record selected</option>
                {contextRecords.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.petName || 'Pet'} - {r.medication || (r.entryType === 'visit' ? 'Visit record' : 'Prescription')}
                  </option>
                ))}
              </select>
              <div className="help-text">
                {selectedRecord
                  ? [selectedRecord.medication, selectedRecord.dosage, selectedRecord.schedule].filter(Boolean).join(' · ')
                  : 'Optional: focus on a specific prescription or visit record.'}
              </div>
            </div>

            <div className="context-counts">
              <div><span>Pets</span><strong>{pets.length}</strong></div>
              <div><span>Appointments</span><strong>{appointments.length}</strong></div>
              <div><span>Records</span><strong>{records.length}</strong></div>
            </div>

            <div className="rail-meta">
              <div><strong>Active:</strong> <span className="mono">{settings.active?.provider || '—'} / {settings.active?.model || '—'}</span></div>
              <div><strong>Last refreshed:</strong> {settings.lastRefreshedAt ? dateTimeLabel(settings.lastRefreshedAt) : 'never'}</div>
            </div>
          </div>
        </aside>

        <section className="assistant-conversation card">
          <div className="card-header conversation-header">
            <div>
              <h2 className="card-title">{activeChatTitle || 'New conversation'}</h2>
              <div className="small muted">
                {activeChatTitle ? 'Saved to your chat history' : 'Saves to your chat history after the first reply'} · Using live records for {owner?.name || 'the signed-in owner'}
              </div>
            </div>
            <span className="badge badge-accent">{TASKS.find((t) => t.value === task)?.label || task}</span>
          </div>

          <div className="conversation-feed">
            <div className="chat-messages" aria-live="polite" ref={messageFeedRef} onScroll={onMessageFeedScroll}>
              {messages.map((m, i) => (
                <div key={i} className={`chat-bubble ${m.role === 'user' ? 'is-user' : 'is-assistant'}`}>
                  <div className="bubble-avatar" aria-hidden="true">{m.role === 'user' ? 'YOU' : 'AI'}</div>
                  <div className="bubble-body">
                    <div className="bubble-head">
                      <span className="bubble-author">{m.role === 'user' ? 'You' : 'Assistant'}</span>
                      {m.ts ? <time className="bubble-time">{timeLabel(m.ts)}</time> : null}
                      {m.role === 'assistant' && m.meta?.model ? (
                        <span className="bubble-model mono">{m.meta.provider} / {m.meta.model}</span>
                      ) : null}
                    </div>
                    <div className="bubble-content">
                      {m.role === 'assistant' ? <AssistantMarkdown content={m.content} /> : m.content}
                    </div>
                  </div>
                </div>
              ))}
              {sending ? (
                <div className="chat-bubble is-assistant">
                  <div className="bubble-avatar" aria-hidden="true">AI</div>
                  <div className="bubble-body">
                    <div className="bubble-head"><span className="bubble-author">Assistant</span></div>
                    <div className="bubble-content muted">Thinking...</div>
                  </div>
                </div>
              ) : null}
            </div>
            {showScrollLatest ? (
              <button type="button" className="scroll-latest-button" onClick={scrollToLatest}>
                Scroll to latest
              </button>
            ) : null}
          </div>

          <div className="chat-disclaimer">{DISCLAIMER}</div>
          <AssistantComposer activePet={activePet} sending={sending} onSend={sendMessage} quickPrompts={QUICK_PROMPTS} />
        </section>
      </div>
    </div>
  );
}
