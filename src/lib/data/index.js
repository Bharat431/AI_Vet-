import { readJsonFile, writeJsonFile, updateJsonFile } from './store';
import { uid } from '@/lib/utils';

/**
 * Data access layer (repository functions).
 * Uses local JSON files in /data so the project runs out of the box.
 * Swap these implementations for a real DB later.
 */

const USERS_FILE = 'users.json';
const PETS_FILE = 'pets.json';
const APPOINTMENTS_FILE = 'appointments.json';
const PRESCRIPTIONS_FILE = 'prescriptions.json';
const SETTINGS_FILE = 'settings.json';

const seedSettings = {
  ai: {
    // Active selection persisted for the app (single-user demo).
    // task is included so the UI/API can restore the last-used feature context.
    activeProvider: process.env.AI_DEFAULT_PROVIDER || 'mock',
    activeModel: '',
    activeTask: 'triage_notes',
    // Cached model catalogs per provider (populated by /api/models/refresh).
    modelCatalog: {
      nvidia: [],
      openrouter: [],
      openai: [],
      mock: [
        { id: 'vet-mock-triage', name: 'Vet Mock (Triage)', provider: 'mock', source: 'mock' },
        { id: 'vet-mock-general', name: 'Vet Mock (General)', provider: 'mock', source: 'mock' },
      ],
    },
    lastRefreshedAt: null,
    // Per-provider metadata from the last refresh (source/warnings) for transparency.
    catalogMeta: {},
  },
};

function mergeSettings(defaults, current) {
  // Shallow+nested merge so older settings.json files remain compatible.
  return {
    ...defaults,
    ...current,
    ai: {
      ...defaults.ai,
      ...(current?.ai || {}),
      modelCatalog: {
        ...defaults.ai.modelCatalog,
        ...(current?.ai?.modelCatalog || {}),
      },
      catalogMeta: {
        ...(defaults.ai.catalogMeta || {}),
        ...(current?.ai?.catalogMeta || {}),
      },
    },
  };
}

export async function getSettings() {
  const current = await readJsonFile(SETTINGS_FILE, seedSettings);
  const merged = mergeSettings(seedSettings, current);
  // Persist merged shape if the file was missing/newly created or older.
  if (JSON.stringify(current) !== JSON.stringify(merged)) {
    await writeJsonFile(SETTINGS_FILE, merged);
  }
  return merged;
}

export async function saveSettings(next) {
  return writeJsonFile(SETTINGS_FILE, mergeSettings(seedSettings, next));
}

export async function updateSettings(updater) {
  return updateJsonFile(SETTINGS_FILE, seedSettings, (current) => {
    const merged = mergeSettings(seedSettings, current);
    const next = updater(merged);
    return mergeSettings(seedSettings, next);
  });
}

// ---------- Users ----------
export async function listUsers() {
  return readJsonFile(USERS_FILE, []);
}

export async function findUserByEmail(email) {
  const users = await listUsers();
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;
  return users.find((u) => String(u.email || '').trim().toLowerCase() === normalized) || null;
}

export async function findUserById(id) {
  const users = await listUsers();
  return users.find((u) => u.id === id) || null;
}

export async function createUser({ name, email, passwordHash, phone = '', city = '' }) {
  const user = {
    id: uid('usr'),
    name,
    email: String(email || '').trim().toLowerCase(),
    phone: String(phone || '').trim(),
    city: String(city || '').trim(),
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  await updateJsonFile(USERS_FILE, [], (users) => [...users, user]);
  return user;
}

export async function updateUser(id, data) {
  let updated = null;
  await updateJsonFile(USERS_FILE, [], (users) =>
    users.map((u) => {
      if (u.id !== id) return u;
      updated = {
        ...u,
        name: data.name?.trim() ?? u.name,
        phone: data.phone?.trim() ?? u.phone ?? '',
        city: data.city?.trim() ?? u.city ?? '',
        updatedAt: new Date().toISOString(),
      };
      return updated;
    })
  );
  return updated;
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return safe;
}

// ---------- Pets ----------
export async function listPetsByOwner(ownerId) {
  const pets = await readJsonFile(PETS_FILE, []);
  return pets.filter((p) => p.ownerId === ownerId).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getPetById(ownerId, petId) {
  const pets = await readJsonFile(PETS_FILE, []);
  return pets.find((p) => p.ownerId === ownerId && p.id === petId) || null;
}

export async function createPet(ownerId, data) {
  const pet = {
    id: uid('pet'),
    ownerId,
    name: data.name?.trim() || 'Unnamed Pet',
    species: data.species?.trim() || '',
    breed: data.breed?.trim() || '',
    age: data.age ?? '',
    weight: data.weight ?? '',
    allergies: data.allergies?.trim() || '',
    notes: data.notes?.trim() || '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await updateJsonFile(PETS_FILE, [], (pets) => [...pets, pet]);
  return pet;
}

export async function updatePet(ownerId, petId, data) {
  let updated = null;
  await updateJsonFile(PETS_FILE, [], (pets) =>
    pets.map((p) => {
      if (p.ownerId !== ownerId || p.id !== petId) return p;
      updated = {
        ...p,
        ...data,
        name: data.name?.trim() ?? p.name,
        species: data.species?.trim() ?? p.species,
        breed: data.breed?.trim() ?? p.breed,
        allergies: data.allergies?.trim() ?? p.allergies ?? '',
        notes: data.notes?.trim() ?? p.notes,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    })
  );
  return updated;
}

export async function deletePet(ownerId, petId) {
  let removed = false;
  await updateJsonFile(PETS_FILE, [], (pets) =>
    pets.filter((p) => {
      const match = p.ownerId === ownerId && p.id === petId;
      if (match) removed = true;
      return !match;
    })
  );
  return removed;
}

// ---------- Appointments ----------
export async function listAppointmentsByOwner(ownerId) {
  const items = await readJsonFile(APPOINTMENTS_FILE, []);
  return items
    .filter((a) => a.ownerId === ownerId)
    .sort((a, b) => `${b.date || ''} ${b.time || ''}`.localeCompare(`${a.date || ''} ${a.time || ''}`));
}

export async function createAppointment(ownerId, data) {
  const appt = {
    id: uid('apt'),
    ownerId,
    petId: data.petId || '',
    petName: data.petName || '',
    date: data.date || '',
    time: data.time || '',
    type: data.type || 'General visit',
    clinic: data.clinic?.trim() || '',
    reason: data.reason?.trim() || '',
    status: data.status || 'Scheduled', // Scheduled | Completed | Cancelled
    notes: data.notes?.trim() || '',
    createdAt: new Date().toISOString(),
  };
  await updateJsonFile(APPOINTMENTS_FILE, [], (items) => [...items, appt]);
  return appt;
}

export async function updateAppointment(ownerId, apptId, data) {
  let updated = null;
  await updateJsonFile(APPOINTMENTS_FILE, [], (items) =>
    items.map((a) => {
      if (a.ownerId !== ownerId || a.id !== apptId) return a;
      updated = { ...a, ...data, clinic: data.clinic?.trim() ?? a.clinic ?? '', reason: data.reason?.trim() ?? a.reason, notes: data.notes?.trim() ?? a.notes, updatedAt: new Date().toISOString() };
      return updated;
    })
  );
  return updated;
}

export async function deleteAppointment(ownerId, apptId) {
  let removed = false;
  await updateJsonFile(APPOINTMENTS_FILE, [], (items) =>
    items.filter((a) => {
      const match = a.ownerId === ownerId && a.id === apptId;
      if (match) removed = true;
      return !match;
    })
  );
  return removed;
}

// ---------- Prescriptions / visit history ----------
export async function listPrescriptionsByOwner(ownerId) {
  const items = await readJsonFile(PRESCRIPTIONS_FILE, []);
  return items
    .filter((p) => p.ownerId === ownerId)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

export async function createPrescription(ownerId, data) {
  const rx = {
    id: uid('rx'),
    ownerId,
    petId: data.petId || '',
    petName: data.petName || '',
    entryType: data.entryType === 'visit' ? 'visit' : 'prescription', // 'prescription' | 'visit'
    medication: data.medication?.trim() || '',
    dosage: data.dosage?.trim() || '',
    schedule: data.schedule?.trim() || '',
    startDate: data.startDate || '',
    endDate: data.endDate || '',
    instructions: data.instructions?.trim() || '',
    prescribedBy: data.prescribedBy?.trim() || '',
    clinic: data.clinic?.trim() || '',
    visitSummary: data.visitSummary?.trim() || '',
    date: data.date || new Date().toISOString().slice(0, 10),
    status: data.status || 'Active', // Active | Completed
    notes: data.notes?.trim() || '',
    createdAt: new Date().toISOString(),
  };
  await updateJsonFile(PRESCRIPTIONS_FILE, [], (items) => [...items, rx]);
  return rx;
}

export async function updatePrescription(ownerId, rxId, data) {
  let updated = null;
  await updateJsonFile(PRESCRIPTIONS_FILE, [], (items) =>
    items.map((p) => {
      if (p.ownerId !== ownerId || p.id !== rxId) return p;
      updated = { ...p, ...data, updatedAt: new Date().toISOString() };
      return updated;
    })
  );
  return updated;
}

export async function deletePrescription(ownerId, rxId) {
  let removed = false;
  await updateJsonFile(PRESCRIPTIONS_FILE, [], (items) =>
    items.filter((p) => {
      const match = p.ownerId === ownerId && p.id === rxId;
      if (match) removed = true;
      return !match;
    })
  );
  return removed;
}
