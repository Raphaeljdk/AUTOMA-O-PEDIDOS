import { db } from '@/lib/db'
import { compare } from 'bcryptjs'
import { NextRequest, NextResponse } from 'next/server'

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

export function createAuthResponse(user: AuthUser, response: NextResponse) {
  const payload = JSON.stringify(user)
  const encoded = Buffer.from(payload).toString('base64')
  response.cookies.set('auth_session', encoded, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 480,
    path: '/'
  })
  return response
}

export function getUserFromRequest(req: NextRequest): AuthUser | null {
  const session = req.cookies.get('auth_session')?.value
  if (!session) return null
  try {
    return JSON.parse(Buffer.from(session, 'base64').toString()) as AuthUser
  } catch {
    return null
  }
}

export function createLogoutResponse(): NextResponse {
  const response = NextResponse.json({ success: true })
  response.cookies.delete('auth_session')
  return response
}
