/**
 * Member administration — ported from js/manager/members.js and roles.js.
 */
import {
  dbRenameMemberData,
  dbSaveMember,
  dbDeleteMember,
  dbSetMemberRole,
  dbSetMemberPassword,
  dbGetMembers,
  logAudit,
  type MemberInput,
} from './db';
import { hashPassword } from './crypto';
import { getSession } from './session';
import type { Member } from '../core/types';

/** Member admin is manager-only (sub-managers can't) — the database enforces it too. */
function requireFullManager(): void {
  if (getSession()?.user.role !== 'manager') throw new Error('Only the manager can do this.');
}

/* Names are the key for every meal/bazar/rent/utility record, so they must be unique
   (case- and space-insensitive) or two members would share one history. */
const sameName = (a?: string, b?: string) =>
  String(a ?? '').trim().replace(/\s+/g, ' ').toLowerCase() === String(b ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** mm-auth drops < > and cuts usernames at 40 characters, so others could never sign in. */
function checkUsername(username: string): void {
  if (username.trim().length > 40) throw new Error('Username must be 40 characters or fewer');
  if (/[<>*\u0000-\u001f]/.test(username.trim())) throw new Error('Username can\'t contain < > or *');
}

export async function addMember(input: MemberInput, existing: Member[]): Promise<void> {
  requireFullManager();
  const name = input.name?.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Name is required');
  if (!input.username?.trim()) throw new Error('Username is required');
  checkUsername(input.username);
  if (!input.password || input.password.length < 6) throw new Error('Password must be at least 6 characters');
  if (existing.some((m) => sameName(m.name, name))) throw new Error(`There's already a member called "${name}" — add a surname or initial`);
  if (existing.some((m) => sameName(m.username, input.username))) throw new Error('Username is taken');
  const hashed = await hashPassword(input.password);
  await dbSaveMember({ ...input, name, username: input.username.trim(), password: hashed, role: 'member' });
  await logAudit('create', 'member', name, `Member "${name}" added`);
}

export async function updateMember(input: MemberInput, existing: Member[]): Promise<void> {
  requireFullManager();
  if (!input.id) throw new Error('Missing member id');
  const name = input.name?.trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Name is required');
  checkUsername(input.username);
  // a direct password write ends every session of that member — here, the manager's own
  if (input.password && input.id === getSession()?.user.memberId)
    throw new Error('Use More → Change Password to change your own password');
  const current = existing.find((m) => m.id === input.id);
  if (!current) throw new Error('Member not found — refresh and try again');
  if (existing.some((m) => m.id !== input.id && sameName(m.name, name))) throw new Error(`There's already a member called "${name}"`);
  if (existing.some((m) => m.id !== input.id && sameName(m.username, input.username))) throw new Error('Username is taken');
  if (input.password && input.password.length < 6) throw new Error('Password must be at least 6 characters');
  const payload: MemberInput = { ...input, name, username: input.username.trim(), role: current.role };
  if (input.password) payload.password = await hashPassword(input.password);
  else delete payload.password;

  // Move the member's history to the new name first; undo it if saving the member fails
  const renamed = current.name !== name;
  const undoRename = renamed ? await dbRenameMemberData(current.name, name) : null;
  try {
    await dbSaveMember(payload);
  } catch (e) {
    await undoRename?.();
    throw e;
  }
  await logAudit('update', 'member', name, renamed ? `Member "${current.name}" renamed to "${name}"` : `Member "${name}" updated`);
}

export async function removeMember(m: Member): Promise<void> {
  requireFullManager();
  await dbDeleteMember(m.id);
  await logAudit('delete', 'member', m.name, `Member "${m.name}" removed`);
}

export async function setSubManager(m: Member, promote: boolean): Promise<void> {
  requireFullManager();
  await dbSetMemberRole(m.id, promote ? 'sub_manager' : 'member');
  await logAudit('update', 'member', m.name, `${m.name} ${promote ? 'promoted to sub-manager' : 'demoted to member'}`);
}

export async function resetMemberPassword(m: Member, newPassword: string): Promise<void> {
  requireFullManager();
  if (!newPassword || newPassword.length < 6) throw new Error('Password must be at least 6 characters');
  await dbSetMemberPassword(m.id, await hashPassword(newPassword));
  await logAudit('update', 'member', m.name, `Password reset for ${m.name}`);
}

/**
 * Transfer manager role. The current manager becomes a member; `target` becomes
 * manager. The session token still says "manager", so this signs out — both people
 * get a fresh token (with their new role) when they sign in again.
 */
export async function transferManagerRole(target: Member): Promise<void> {
  requireFullManager();
  const me = getSession()?.user;
  if (!me?.memberId) throw new Error('Not signed in');
  await dbSetMemberRole(target.id, 'manager');
  // both before stepping down: that ends this session, and the database would refuse them
  await logAudit('update', 'member', target.name, `Manager role transferred to ${target.name}`);
  const { clearPushToken } = await import('./push');
  await clearPushToken();
  await dbSetMemberRole(me.memberId, 'member');
}

export async function refreshMembers(): Promise<Member[]> {
  return dbGetMembers();
}
