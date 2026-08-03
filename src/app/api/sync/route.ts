import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Nao autenticado' }, { status: 401 })

    // Buscar ultimos logs de sync
    const syncLogs = await db.appLog.findMany({
      where: { message: { startsWith: 'SYNC:' } },
      orderBy: { timestamp: 'desc' },
      take: 20,
    })

    // Ultimo sync bem sucedido
    const lastSuccess = syncLogs.find(l => l.message.includes('SUCESSO'))
    const lastError = syncLogs.find(l => l.message.includes('ERRO'))
    const totalSyncs = syncLogs.length

    // Buscar total de pedidos no banco
    const totalPedidos = await db.order.count()
    const dataUltimaAtualizacao = await db.order.findFirst({
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })

    // Extrair info do agente
    const agentInfo = syncLogs.length > 0 ? {
      ativo: (Date.now() - syncLogs[0].timestamp.getTime()) < 300000, // ativo se reportou nos ultimos 5 min
      ultimoReporte: syncLogs[0].timestamp,
    } : { ativo: false, ultimoReporte: null }

    return NextResponse.json({
      agente: agentInfo,
      ultimoSync: lastSuccess ? {
        data: lastSuccess.timestamp,
        mensagem: lastSuccess.message,
      } : null,
      ultimoErro: lastError ? {
        data: lastError.timestamp,
        mensagem: lastError.message,
      } : null,
      totalSyncs,
      totalPedidos,
      dataUltimaAtualizacao: dataUltimaAtualizacao?.createdAt || null,
      historico: syncLogs.map(l => ({
        data: l.timestamp,
        mensagem: l.message.replace('SYNC: ', ''),
        level: l.level,
      })),
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    // Esta rota é chamada pelo agente local (sem auth de cookie)
    // Usa um header de autorização simples com a senha do admin
    const authHeader = req.headers.get('x-sync-key')
    if (!authHeader || authHeader !== 'polyexcel-sync-2024') {
      return NextResponse.json({ error: 'Chave de sync invalida' }, { status: 401 })
    }

    const body = await req.json()
    const { status, mensagem, importados, atualizados, ignorados, emb, mpg, fornecedores, arquivo } = body

    await db.appLog.create({
      data: {
        timestamp: new Date(),
        level: status === 'erro' ? 'ERROR' : 'INFO',
        message: `SYNC: ${mensagem}${importados !== undefined ? ` | ${importados} novos, ${atualizados || 0} atualizados, ${ignorados || 0} ignorados` : ''}${emb !== undefined ? ` | EMB: ${emb}, MPG: ${mpg}, Forn: ${fornecedores}` : ''}${arquivo ? ` | Arquivo: ${arquivo}` : ''}`,
      },
    })

    return NextResponse.json({ success: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
