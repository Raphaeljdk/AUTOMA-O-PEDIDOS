import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'
import * as XLSX from 'xlsx'

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Nao autenticado' }, { status: 401 })
    if (user.role !== 'admin' && user.role !== 'gerente') {
      return NextResponse.json({ error: 'Sem permissao' }, { status: 403 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null
    if (!file) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true })
    const sheetName = workbook.SheetNames[0]
    const sheet = workbook.Sheets[sheetName]
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: null })

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Planilha vazia' }, { status: 400 })
    }

    // Mapear colunas - suporta varias nomenclaturas
    const getCol = (row: Record<string, any>, keys: string[]) => {
      for (const k of keys) {
        const found = Object.keys(row).find(rk => rk.toLowerCase().trim().includes(k.toLowerCase()))
        if (found && row[found] != null) return String(row[found]).trim()
      }
      return null
    }

    const getNum = (row: Record<string, any>, keys: string[]): number | null => {
      for (const k of keys) {
        const found = Object.keys(row).find(rk => rk.toLowerCase().trim().includes(k.toLowerCase()))
        if (found && row[found] != null) {
          const n = parseFloat(String(row[found]).replace(',', '.'))
          return isNaN(n) ? null : n
        }
      }
      return null
    }

    const parseDate = (val: string | null | Date): Date | null => {
      if (!val) return null
      // Se ja veio como Date do xlsx (cellDates: true)
      if (val instanceof Date && !isNaN(val.getTime())) return val
      const str = String(val).trim()
      if (!str) return null
      // formato DD/MM/YYYY
      const parts = str.split('/')
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]))
        return isNaN(d.getTime()) ? null : d
      }
      // formato ISO ou timestamp Excel
      const d = new Date(str)
      return isNaN(d.getTime()) ? null : d
    }

    let imported = 0
    let updated = 0
    let ignored = 0

    for (const row of rows) {
      const pedido = getCol(row, ['pedido', 'n do pedido', 'n\u00ba do pedido', 'n\u00ba', 'n\u00ba pedido'])
      if (!pedido) { ignored++; continue }

      const fornecedor = getCol(row, ['fornecedor']) || 'N/A'
      const itemRaw = getCol(row, ['item']) || 'EMB'
      const item = itemRaw.toUpperCase() === 'MPG' ? 'MPG' : 'EMB'
      const descricao = getCol(row, ['dscription', 'descricao', 'description', 'desc']) || ''
      const dataEntrega = parseDate(getCol(row, ['dt entrega', 'data entrega', 'entrega', 'data', 'dt. entrega', 'prevista'])
        ?? (row['Dt. Entrega'] ?? row['Data Entrega'] ?? row['Entrega'] ?? null))
      const quantidade = getNum(row, ['quantidade', 'qtd', 'qty'])
      const unidade = getCol(row, ['unidade', 'un', 'und']) || 'UN'
      const valorUnit = getNum(row, ['valor unit', 'valor', 'valor unit.', 'preco', 'preco unit', 'valor unitario'])
      const moeda = getCol(row, ['moeda']) || 'BRL'
      const statusRaw = getCol(row, ['status']) || 'Pendente'
      const status = ['Entregue', 'ENTREGUE', 'entregue'].includes(statusRaw) ? 'Entregue'
        : ['CANCELADO', 'Cancelado', 'cancelado'].includes(statusRaw) ? 'Cancelado'
        : 'Pendente'

      // Tentar encontrar pedido existente
      const existing = await db.order.findFirst({ where: { pedido } })

      if (existing) {
        // Atualizar pedido existente
        await db.order.update({
          where: { id: existing.id },
          data: { fornecedor, item, descricao, dataEntrega, quantidade, unidade, valorUnit, moeda, status },
        })
        updated++
      } else {
        // Criar novo pedido
        await db.order.create({
          data: { pedido, fornecedor, item, descricao, dataEntrega, quantidade, unidade, valorUnit, moeda, status },
        })
        imported++
      }
    }

    const total = imported + updated

    // Registrar log
    await db.appLog.create({
      data: {
        timestamp: new Date(),
        level: 'INFO',
        message: `Planilha importada por ${user.nome}: ${imported} novos, ${updated} atualizados, ${ignored} ignorados. Arquivo: ${file.name}`,
      },
    })

    // Registrar na historico de execucao
    await db.executionHistory.create({
      data: {
        dataExecucao: new Date(),
        totalPedidos: total,
        ignorados: ignored,
        arquivoGerado: file.name,
        status: 'sucesso',
      },
    })

    // Estatisticas
    const allOrders = await db.order.findMany()
    const emb = allOrders.filter(o => o.item === 'EMB').length
    const mpg = allOrders.filter(o => o.item === 'MPG').length
    const fornecedores = new Set(allOrders.map(o => o.fornecedor)).size

    return NextResponse.json({
      success: true,
      message: `Importacao concluida!`,
      importados: imported,
      atualizados: updated,
      ignorados: ignored,
      emb,
      mpg,
      fornecedores,
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Erro na importacao' }, { status: 500 })
  }
}
