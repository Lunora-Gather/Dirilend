import type { Session } from "./session";

function union(left: string[], right: string[]) {
  return [...new Set([...left, ...right])];
}

/** Records only accumulate. Neither a slower win nor an old tab can lower them. */
function records(local: Session, incoming: Session) {
  const best = { ...local.best };
  for (const [id, turns] of Object.entries(incoming.best)) {
    best[id] = Math.min(best[id] ?? Infinity, turns);
  }
  return {
    best,
    inherited: union(local.inherited ?? [], incoming.inherited ?? []),
    completed: union(local.completed, incoming.completed),
    challengeCompleted: union(local.challengeCompleted, incoming.challengeCompleted),
    dailyDone: union(local.dailyDone, incoming.dailyDone),
    hintsSeen: union(local.hintsSeen, incoming.hintsSeen),
  };
}

function campaign(s: Session) {
  const { levelId, state, history, actions, mode, challengeRestartsLeft } = s;
  return { levelId, state, history, actions, mode, challengeRestartsLeft };
}

/** An incoming save is a read. Never send this projection back to storage. */
export function receive(local: Session, incoming: Session, today: string): Session {
  const room = local.secretId && local.secrets?.[local.secretId];
  const playing = room || local.state.turn > 0 || local.mode === "challenge" || local.daily?.date === today;
  return {
    ...incoming, ...records(local, incoming),
    ...(playing && { ...campaign(local), dailyActive: local.dailyActive, secretId: local.secretId }),
    ...(room && { secrets: { ...incoming.secrets, [room.levelId]: room } }),
    ...(local.dailyActive && { daily: local.daily }),
  };
}

/** Publish only the slices touched by this local command. A preference
 * update must never claim the shared resume position. */
export function forStorage(previous: Session, next: Session, shared: Session): Session {
  if (previous === shared) return next;
  const changedCampaign = previous.state !== next.state;
  const changedDaily = previous.daily !== next.daily;
  const changedSecret = previous.secrets !== next.secrets && next.secretId && next.secrets?.[next.secretId];
  const navigating = changedSecret || previous.secretId !== next.secretId || changedCampaign || changedDaily || previous.dailyActive !== next.dailyActive;
  return {
    ...shared, ...records(shared, next),
    ...(changedCampaign && campaign(next)),
    ...(changedDaily && { daily: next.daily }),
    ...(changedSecret && { secrets: { ...shared.secrets, [changedSecret.levelId]: changedSecret } }),
    ...(navigating && { dailyActive: next.dailyActive, secretId: next.secretId }),
    language: previous.language !== next.language ? next.language : shared.language,
    theme: previous.theme !== next.theme ? next.theme : shared.theme,
    muted: previous.muted !== next.muted ? next.muted : shared.muted,
    reduceMotion: previous.reduceMotion !== next.reduceMotion ? next.reduceMotion : shared.reduceMotion,
  };
}
