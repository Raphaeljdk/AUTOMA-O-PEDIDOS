import { db } from '@/lib/db'
import { compare } from 'bcryptjs'
import { cookies } from 'next/headers'

export interface AuthUser {
  id: string
  username: string
  nome: string
  role: string
  email: string
}

export async function authenticateUser(username: string, password: string): Promise<AuthUser | null> {
  const user = await db.user.findUnique({ where: { username } })
  if (!user || !user.ativo) return null
  const valid = await compare(password, user.password)
  if (!valid) return null
  await db.user.update({ where: { id: user.id }, data: { ultimoAcesso: new Date() } })
  return { id: user.id, username: user.username, nome: user.nome, role: user.role, email: user.email }
}

export async function setAuthCookie(user: AuthUser) {
  const payload = JSON.stringify(user)
  const encoded = Buffer.from(payload).toString('base64')
  const cookieStore = await cookies()
  cookieStore.set('auth_session', encoded, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 480,
    path: '/'
  })
}

export async function getAuthUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies()
  const session = cookieStore.get('auth_session')?.value
  if (!session) return null
  try {
    return JSON.parse(Buffer.from(session, 'base64').toString()) as AuthUser
  } catch {
    return null
  }
}

export async function clearAuthCookie() {
  const cookieStore = await cookies()
  cookieStore.delete('auth_session')
}