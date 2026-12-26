import { supabase } from './supabase'
import type { AvatarSpec } from '../components/Avatar'

export type Profile = { id: string; username: string; avatar: AvatarSpec }

export type Contact = {
  connection_id: string
  contact_id: string
  username: string
  avatar: AvatarSpec
  in_core: boolean
  last_activity_at: string
  days_quiet: number
  outskirts: boolean
  unread: boolean
  important_unread: boolean
  tag_ids: string[]
}

export type Invite = {
  connection_id: string
  incoming: boolean
  username: string
  avatar: AvatarSpec
  reason: string
  created_at: string
}

export type Tag = { id: string; name: string; color: string }

export type Message = {
  id: string
  connection_id: string
  sender_id: string
  body: string
  important: boolean
  created_at: string
  deliver_at: string
  edited_at: string | null
}

type PgError = { message: string; code?: string; details?: string }

/** Turn database errors into sentences a villager can act on. */
export function friendly(e: unknown): string {
  const err = e as PgError
  const msg = err?.message ?? String(e)
  if (err?.code === '23505' && msg.includes('username')) return 'That username is taken.'
  if (msg.includes('profiles_username_check')) return 'Usernames are 3–20 letters, numbers or _.'
  if (msg.includes('messages_body_check1')) return 'Village is words only — no emoji.'
  if (msg.includes('messages_body_check')) return 'Messages are 1–221 characters.'
  if (msg.includes('tags_owner_id_name_key')) return 'You already have a tag with that name.'
  if (msg.includes('Invalid login credentials')) return 'Email or password is wrong.'
  return msg
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(friendly(error))
  return data as T
}

function check<T>(res: { data: T | null; error: PgError | null }): T {
  if (res.error) throw new Error(friendly(res.error))
  return res.data as T
}

export const api = {
  myProfile: async (userId: string) =>
    check(await supabase.from('profiles').select('id, username, avatar').eq('id', userId).maybeSingle()) as Profile | null,
  claimInvite: (code: string, username: string, avatar: AvatarSpec) =>
    rpc<void>('claim_invite', { p_code: code, p_username: username, p_avatar: avatar }),
  updateProfile: async (userId: string, patch: Partial<Pick<Profile, 'username' | 'avatar'>>) =>
    check(await supabase.from('profiles').update(patch).eq('id', userId)),

  myContacts: () => rpc<Contact[]>('my_contacts'),
  myInvites: () => rpc<Invite[]>('my_invites'),
  sendInvite: (username: string, reason: string) =>
    rpc<string>('send_contact_invite', { p_username: username, p_reason: reason }),
  acceptInvite: (connectionId: string) => rpc<void>('accept_contact_invite', { p_connection: connectionId }),
  removeConnection: async (connectionId: string) =>
    check(await supabase.from('connections').delete().eq('id', connectionId)),
  report: (connectionId: string, reason: string, block: boolean) =>
    rpc<void>('report_contact', { p_connection: connectionId, p_reason: reason, p_block: block }),
  setCore: async (connectionId: string, inCore: boolean) =>
    check(await supabase.from('contact_prefs').update({ in_core: inCore }).eq('connection_id', connectionId)),
  markRead: async (connectionId: string) =>
    check(
      await supabase
        .from('contact_prefs')
        .update({ last_read_at: new Date().toISOString() })
        .eq('connection_id', connectionId),
    ),

  tags: async () => check(await supabase.from('tags').select('id, name, color').order('created_at')) as Tag[],
  createTag: async (name: string, color: string) =>
    check(await supabase.from('tags').insert({ name: name.trim(), color }).select('id, name, color').single()) as Tag,
  updateTag: async (id: string, patch: Partial<Pick<Tag, 'name' | 'color'>>) =>
    check(await supabase.from('tags').update(patch).eq('id', id)),
  deleteTag: async (id: string) => check(await supabase.from('tags').delete().eq('id', id)),
  addTag: async (tagId: string, connectionId: string) =>
    check(await supabase.from('contact_tags').insert({ tag_id: tagId, connection_id: connectionId })),
  removeTag: async (tagId: string, connectionId: string) =>
    check(await supabase.from('contact_tags').delete().eq('tag_id', tagId).eq('connection_id', connectionId)),

  messages: async (connectionId: string) =>
    check(
      await supabase
        .from('messages')
        .select('id, connection_id, sender_id, body, important, created_at, deliver_at, edited_at')
        .eq('connection_id', connectionId)
        .order('created_at'),
    ) as Message[],
  send: async (connectionId: string, body: string, important: boolean) =>
    check(await supabase.from('messages').insert({ connection_id: connectionId, body, important })),
  edit: async (id: string, body: string, important: boolean) =>
    check(await supabase.from('messages').update({ body, important }).eq('id', id)),
  withdraw: async (id: string) => check(await supabase.from('messages').delete().eq('id', id)),

  inviteCodes: async () =>
    check(
      await supabase.from('invite_codes').select('code, used_at').order('created_at', { ascending: false }),
    ) as { code: string; used_at: string | null }[],
  createInviteCode: () => rpc<string>('create_invite_code'),
  deleteAccount: () => rpc<void>('delete_account'),
}
