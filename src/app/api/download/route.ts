import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'
import * as XLSX from 'xlsx'

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const periodo = searchParams.get('periodo') || '90d'
    const itemFilter = searchParams.get('item') || 'all'
    const fornecedor = searchParams.get('fornecedor') || 'all'
    const statusFilter = searchParams.get('status') || 'all'
    const tipo = searchParams.get('tipo') || 'completo'

    const where: any = {}

    if (periodo && periodo !== 'all') {
      const days = parseInt(periodo.replace('d', ''))
      const cutoff = new Date()
      cutoff.setDate(cutoff.getDate() - days)
      where.dataEntrega = { gte: cutoff }
    }

    if (tipo === 'semanal' || tipo === 'email') {
      const nextMon = new Date()
      if (nextMon.getDay() === 1) {
        nextMon.setDate(nextMon.getDate() + 7)
      } else {
        const daysUntilMon = (8 - nextMon.getDay()) % 7
        nextMon.setDate(nextMon.getDate() + daysUntilMon)
      }
      nextMon.setHours(0, 0, 0, 0)
      const nextFri = new Date(nextMon)
      nextFri.setDate(nextFri.getDate() + 4)
      nextFri.setHours(23, 59, 59, 999)
      where.dataEntrega = { gte: nextMon, lte: nextFri }
    }

    if (itemFilter && itemFilter !== 'all') where.item = itemFilter
    if (fornecedor && fornecedor !== 'all') where.fornecedor = fornecedor
    if (statusFilter && statusFilter !== 'all') where.status = statusFilter

    const orders = await db.order.findMany({
      where,
      orderBy: { dataEntrega: 'asc' },
    })

    const data = orders.map((o, idx) => ({
      '#': idx + 1,
      'Pedido': o.pedido,
      'Fornecedor': o.fornecedor,
      'Item': o.item,
      'Descricao': o.descricao,
      'Data Entrega': o.dataEntrega ? new Date(o.dataEntrega).toLocaleDateString('pt-BR') : '',
      'Quantidade': o.quantidade ?? '',
      'Unidade': o.unidade ?? '',
      'Valor Unit.': o.valorUnit ?? '',
      'Moeda': o.moeda ?? '',
      'Status': o.status,
    }))

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(data)
    ws['!cols'] = [
      { wch: 5 }, { wch: 15 }, { wch: 30 }, { wch: 8 }, { wch: 40 },
      { wch: 14 }, { wch: 12 }, { wch: 8 }, { wch: 12 }, { wch: 8 }, { wch: 12 },
    ]
    XLSX.utils.book_append_sheet(wb, ws, 'Pedidos')

    const emb = orders.filter(o => o.item === 'EMB').length
    const mpg = orders.filter(o => o.item === 'MPG').length
    const pendentes = orders.filter(o => o.status === 'Pendente').length
    const entregues = orders.filter(o => o.status === 'Entregue').length
    const fornecedores = [...new Set(orders.map(o => o.fornecedor))]

    const resumo = [
      { 'Metrica': 'Total de Pedidos', 'Valor': orders.length },
      { 'Metrica': 'Pedidos EMB', 'Valor': emb },
      { 'Metrica': 'Pedidos MPG', 'Valor': mpg },
      { 'Metrica': 'Pendentes', 'Valor': pendentes },
      { 'Metrica': 'Entregues', 'Valor': entregues },
      { 'Metrica': 'Fornecedores', 'Valor': fornecedores.length },
    ]
    const wsResumo = XLSX.utils.json_to_sheet(resumo)
    wsResumo['!cols'] = [{ wch: 25 }, { wch: 15 }]
    XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo')

    if (tipo === 'email') {
      for (const forn of fornecedores) {
        const pedidosForn = orders.filter(o => o.fornecedor === forn)
        const fornData = pedidosForn.map((o, idx) => ({
          '#': idx + 1,
          'Pedido': o.pedido,
          'Item': o.item,
          'Descricao': o.descricao,
          'Data Entrega': o.dataEntrega ? new Date(o.dataEntrega).toLocaleDateString('pt-BR') : '',
          'Quantidade': o.quantidade ?? '',
          'Unidade': o.unidade ?? '',
          'Valor Unit.': o.valorUnit ?? '',
          'Moeda': o.moeda ?? '',
        }))
        const sheetName = forn.substring(0, 31)
        const wsForn = XLSX.utils.json_to_sheet(fornData)
        wsForn['!cols'] = [
          { wch: 5 }, { wch: 15 }, { wch: 8 }, { wch: 40 }, { wch: 14 },
          { wch: 12 }, { wch: 8 }, { wch: 12 }, { wch: 8 },
        ]
        XLSX.utils.book_append_sheet(wb, wsForn, sheetName)
      }
    }

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })

    const label = tipo === 'semanal' ? 'pedidos_semanal' : tipo === 'email' ? 'pedidos_email' : 'relatorio_pedidos'
    const fileName = `${label}_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`

    await db.appLog.create({
      data: {
        timestamp: new Date(),
        level: 'INFO',
        message: `Download Excel (${tipo}): ${fileName} - ${orders.length} pedidos por ${user.nome}`,
      },
    })

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Erro ao gerar download' }, { status: 500 })
  }
}
