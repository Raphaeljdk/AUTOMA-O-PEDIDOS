import { NextRequest, NextResponse } from 'next/server'
import { authenticateUser, setAuthCookie } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await req.json()
    if (!username || !password) {
      return NextResponse.json({ error: 'Preencha todos os campos.' }, { status: 400 })
    }
    const user = await authenticateUser(username, password)
    if (!user) {
      return NextResponse.json({ error: 'Usuário ou senha inválidos!' }, { status: 401 })
    }
    await setAuthCookie(user)
    return NextResponse.json({ success: true, user })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Erro interno' }, { status: 500 })
  }
}