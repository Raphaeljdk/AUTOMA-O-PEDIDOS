import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    const { searchParams } = new URL(req.url)
    const level = searchParams.get('level') || 'all'
    const search = searchParams.get('search') || ''
    const where: any = {}
    if (level !== 'all') where.level = level
    if (search) where.message = { contains: search }
    const logs = await db.appLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: 500
    })
    return NextResponse.json({
      logs: logs.map(l => ({ ...l, timestamp: l.timestamp.toISOString() }))
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
