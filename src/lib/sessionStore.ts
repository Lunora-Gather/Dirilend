import { advance, newSession, resume, transition, type Command, type Session } from "../game/session";
import { forStorage, receive } from "../game/sync";
import type { Action } from "../engine/types";
import { loadSave, prefersReducedMotion, readRawSave, SAVE_VERSION, persistSave } from "./storage";

function restore(raw: string | null): Session | null {
  const save = loadSave(raw);
  if (!save) return null;
  const { version: _version, dailyActive, ...data } = save;
  return { ...data, dailyActive: dailyActive ?? Boolean(data.daily && !data.dailyDone.includes(data.daily.date)) };
}

/** One store per mounted game. Commands run against the latest snapshot even
 * when React batches inputs. Only initialization and local commands can write. */
export function createSessionStore(today: string) {
  let raw = readRawSave();
  const loaded = restore(raw);
  let shared = loaded ?? newSession(prefersReducedMotion());
  let snapshot = { session: resume(shared, today), saveAvailable: true };
  const listeners = new Set<() => void>();
  const publish = (session: Session, saveAvailable = snapshot.saveAvailable) => {
    snapshot = { session, saveAvailable };
    listeners.forEach(listener => listener());
  };

  function sync(date: string) {
    // Read the latest value, since events from a background tab may be queued.
    const value = readRawSave();
    if (value === raw) return false;
    raw = value;
    const incoming = restore(value);
    if (!incoming) return false;
    shared = incoming;
    const local = snapshot.session;
    const next = receive(local, resume(incoming, date), date);
    publish(next);
    // Restoring a preference change also creates a fresh turn-zero state.
    // Only announce a sync if the visible board actually changed.
    return local.secretId !== next.secretId || local.levelId !== next.levelId || local.state.turn !== next.state.turn ||
      local.mode !== next.mode || local.dailyActive !== next.dailyActive;
  }

  function persist(local: Session, outgoing: Session) {
    const written = persistSave({ version: SAVE_VERSION, ...outgoing });
    // Keep failed writes in memory for retry on the next local command.
    shared = outgoing;
    if (written !== null) raw = written;
    publish(local, written !== null);
  }

  function commit(before: Session, next: Session) {
    if (next === before) return false;
    const outgoing = forStorage(before, next, shared);
    persist(next, outgoing);
    return true;
  }

  let initialized = false;
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    initialize() {
      if (initialized) return;
      initialized = true;
      if (raw !== readRawSave()) sync(today);
      else if (!loaded || snapshot.session !== shared) persist(snapshot.session, snapshot.session);
    },
    sync,
    send(command: Command, date: string) {
      sync(date);
      const before = snapshot.session;
      return commit(before, transition(before, date, command));
    },
    play(action: Action, date: string) {
      sync(date);
      const before = snapshot.session;
      const turn = advance(before, date, action);
      commit(before, turn.session);
      return turn;
    },
  };
}
