import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/auth'
import * as XLSX from 'xlsx'
import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

const NETWORK_PATH = process.env.SYNC_FOLDER_PATH || '\\\\192.168.202.21\\CaminhosSAP\\SBO_SHARE\\Integracao Arquivos\\Suprimentos'
const FILE_PATTERN = 'PEDIDOS DE COMPRAS  GERAL'

function getCol(row: Record<string, any>, keys: string[]) {
  for (const k of keys) {
    const found = Object.keys(row).find(rk => rk.toLowerCase().trim().includes(k.toLowerCase()))
    if (found && row[found] != null) return String(row[found]).trim()
  }
  return null
}

function getNum(row: Record<string, any>, keys: string[]): number | null {
  for (const k of keys) {
    const found = Object.keys(row).find(rk => rk.toLowerCase().trim().includes(k.toLowerCase()))
    if (found && row[found] != null) {
      const n = parseFloat(String(row[found]).replace(',', '.'))
      return isNaN(n) ? null : n
    }
  }
  return null
}

function parseDate(val: string | null | Date): Date | null {
  if (!val) return null
  if (val instanceof Date && !isNaN(val.getTime())) return val
  const str = String(val).trim()
  if (!str) return null
  const parts = str.split('/')
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]))
    return isNaN(d.getTime()) ? null : d
  }
  const d = new Date(str)
  return isNaN(d.getTime()) ? null : d
}

async function processWorkbook(buffer: Buffer, source: string) {
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: null })

  if (rows.length === 0) return { imported: 0, updated: 0, ignored: 0 }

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

    const existing = await db.order.findFirst({ where: { pedido } })
    if (existing) {
      await db.order.update({
        where: { id: existing.id },
        data: { fornecedor, item, descricao, dataEntrega, quantidade, unidade, valorUnit, moeda, status },
      })
      updated++
    } else {
      await db.order.create({ data: { pedido, fornecedor, item, descricao, dataEntrega, quantidade, unidade, valorUnit, moeda, status } })
      imported++
    }
  }

  return { imported, updated, ignored }
}

function findFile(dirPath: string, pattern: string): string | null {
  try {
    const files = readdirSync(dirPath)
    const match = files.find(f => f.toUpperCase().includes(pattern.toUpperCase()) && f.endsWith('.xlsx'))
    return match ? join(dirPath, match) : null
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Nao autenticado' }, { status: 401 })
    if (user.role !== 'admin' && user.role !== 'gerente') {
      return NextResponse.json({ error: 'Sem permissao' }, { status: 403 })
    }

    // Verificar se esta rodando localmente (nao Vercel)
    if (process.env.VERCEL) {
      return NextResponse.json({
        error: 'Sync local nao disponivel no servidor em nuvem. Execute o app localmente para acessar a pasta de rede.',
        cloud: true,
      }, { status: 400 })
    }

    // Buscar arquivo na pasta de rede
    const filePath = findFile(NETWORK_PATH, FILE_PATTERN)
    if (!filePath) {
      return NextResponse.json({ error: `Arquivo '${FILE_PATTERN}' nao encontrado em: ${NETWORK_PATH}` }, { status: 404 })
    }

    // Ler e processar
    const buffer = readFileSync(filePath)
    const result = await processWorkbook(buffer, filePath)
    const total = result.imported + result.updated

    // Log
    await db.appLog.create({
      data: {
        timestamp: new Date(),
        level: 'INFO',
        message: `SYNC: SUCESSO - ${result.imported} novos, ${result.updated} atualizados, ${result.ignored} ignorados | Arquivo: ${filePath}`,
      },
    })

    await db.executionHistory.create({
      data: { dataExecucao: new Date(), totalPedidos: total, ignorados: result.ignored, arquivoGerado: filePath, status: 'sucesso' },
    })

    const allOrders = await db.order.findMany()
    const emb = allOrders.filter(o => o.item === 'EMB').length
    const mpg = allOrders.filter(o => o.item === 'MPG').length
    const fornecedores = new Set(allOrders.map(o => o.fornecedor)).size

    return NextResponse.json({
      success: true,
      message: 'Sync concluido!',
      ...result,
      emb, mpg, fornecedores,
      arquivo: filePath,
      dataSync: new Date().toISOString(),
    })
  } catch (e: any) {
    // Log do erro
    try {
      await db.appLog.create({
        data: { timestamp: new Date(), level: 'ERROR', message: `SYNC: ERRO - ${e.message}` },
      })
    } catch { /* db might be down */ }
    return NextResponse.json({ error: e.message || 'Erro no sync local' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromRequest(req)
    if (!user) return NextResponse.json({ error: 'Nao autenticado' }, { status: 401 })

    // Verificar se esta rodando localmente
    const isLocal = !process.env.VERCEL
    const folderExists = isLocal ? (() => { try { readdirSync(NETWORK_PATH); return true } catch { return false } })() : false
    const filePath = folderExists ? findFile(NETWORK_PATH, FILE_PATTERN) : null

    // Ultimo sync
    const lastSyncLog = await db.appLog.findFirst({
      where: { message: { startsWith: 'SYNC: SUCESSO' } },
      orderBy: { timestamp: 'desc' },
    })
    const lastErrorLog = await db.appLog.findFirst({
      where: { message: { startsWith: 'SYNC: ERRO' } },
      orderBy: { timestamp: 'desc' },
    })
    const totalPedidos = await db.order.count()

    return NextResponse.json({
      isLocal,
      folderExists,
      filePath,
      networkPath: NETWORK_PATH,
      filePattern: FILE_PATTERN,
      lastSync: lastSyncLog ? { data: lastSyncLog.timestamp.toISOString(), mensagem: lastSyncLog.message } : null,
      lastError: lastErrorLog ? { data: lastErrorLog.timestamp.toISOString(), mensagem: lastErrorLog.message } : null,
      totalPedidos,
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
