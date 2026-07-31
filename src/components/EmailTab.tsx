'use client';

import { useState, useEffect, useCallback } from 'react';
import { Mail, Download, Copy, Check, Loader2, Send, FileSpreadsheet, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

interface Order {
  id: string;
  pedido: string;
  fornecedor: string;
  item: string;
  descricao: string;
  dataEntrega: string | null;
  quantidade: number;
  unidade: string;
  valorUnit: number;
  moeda: string;
  status: string;
}

export default function EmailTab() {
  const [loading, setLoading] = useState(true);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [byFornecedor, setByFornecedor] = useState<Record<string, Order[]>>({});
  const [fornecedores, setFornecedores] = useState<string[]>([]);
  const [periodoStr, setPeriodoStr] = useState('');
  const [totalPedidos, setTotalPedidos] = useState(0);
  const [emb, setEmb] = useState(0);
  const [mpg, setMpg] = useState(0);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [selectedForn, setSelectedForn] = useState<string | null>(null);
  const [selectedOrders, setSelectedOrders] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/email');
      const data = await res.json();
      setAllOrders(data.orders || []);
      setByFornecedor(data.byFornecedor || {});
      setFornecedores(data.fornecedores || []);
      setPeriodoStr(data.periodoStr || '');
      setTotalPedidos(data.totalPedidos || 0);
      setEmb(data.emb || 0);
      setMpg(data.mpg || 0);
      setEmailSubject(data.emailSubject || '');
      setEmailBody(data.emailBody || '');
      // Selecionar todos por padrão
      setSelectedOrders(new Set((data.orders || []).map((o: Order) => o.id)));
    } catch {
      toast.error('Erro ao carregar pedidos da semana');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const toggleOrder = (id: string) => {
    setSelectedOrders(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = (forn: string) => {
    const fornOrders = byFornecedor[forn] || [];
    const allSelected = fornOrders.every(o => selectedOrders.has(o.id));
    setSelectedOrders(prev => {
      const next = new Set(prev);
      fornOrders.forEach(o => {
        if (allSelected) next.delete(o.id);
        else next.add(o.id);
      });
      return next;
    });
  };

  const toggleAllGlobal = () => {
    if (selectedOrders.size === allOrders.length) {
      setSelectedOrders(new Set());
    } else {
      setSelectedOrders(new Set(allOrders.map(o => o.id)));
    }
  };

  const getSelectedText = () => {
    const selected = allOrders.filter(o => selectedOrders.has(o.id));
    const selectedByForn: Record<string, Order[]> = {};
    for (const o of selected) {
      const key = o.fornecedor || 'N/A';
      if (!selectedByForn[key]) selectedByForn[key] = [];
      selectedByForn[key].push(o);
    }
    const forns = Object.keys(selectedByForn).sort();

    let text = `Boa tarde !!\n\nSegue pedidos para entrega da proxima semana!!\n\n`;
    text += `RELATORIO DE PEDIDOS ( EMB E MPG ) DA SEMANA SEGUINTE\n`;
    text += `Periodo: ${periodoStr}\n`;
    text += `Total de pedidos: ${selected.length}\n`;
    text += `-`.repeat(60) + `\n\n`;

    for (const forn of forns) {
      const pedidos = selectedByForn[forn];
      text += `FORNECEDOR: ${forn} (${pedidos.length} pedidos)\n`;
      text += `-`.repeat(40) + `\n`;
      for (const p of pedidos) {
        const dt = p.dataEntrega ? new Date(p.dataEntrega).toLocaleDateString('pt-BR') : 'Sem data';
        text += `  Pedido: ${p.pedido} | Item: ${p.item} | Entrega: ${dt}`;
        if (p.quantidade) text += ` | Qtd: ${p.quantidade} ${p.unidade || ''}`;
        if (p.valorUnit) text += ` | Valor: R$ ${Number(p.valorUnit).toFixed(2)}`;
        text += `\n`;
        text += `  Descricao: ${p.descricao}\n\n`;
      }
      text += `\n`;
    }

    text += `-`.repeat(60) + `\n`;
    text += `Total geral: ${selected.length} pedidos | EMB: ${selected.filter(o => o.item === 'EMB').length} | MPG: ${selected.filter(o => o.item === 'MPG').length}\n`;
    return text;
  };

  const handleCopySubject = async () => {
    try {
      await navigator.clipboard.writeText(emailSubject);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('Assunto copiado!');
    } catch {
      toast.error('Erro ao copiar');
    }
  };

  const handleCopyBody = async () => {
    const text = getSelectedText();
    try {
      await navigator.clipboard.writeText(text);
      setEmailCopied(true);
      setTimeout(() => setEmailCopied(false), 2000);
      toast.success('Texto do email copiado!');
    } catch {
      toast.error('Erro ao copiar');
    }
  };

  const handleDownloadExcel = async () => {
    setDownloading(true);
    try {
      const selected = allOrders.filter(o => selectedOrders.has(o.id));
      if (selected.length === 0) {
        toast.error('Selecione ao menos um pedido');
        setDownloading(false);
        return;
      }
      const res = await fetch('/api/download?tipo=email');
      if (!res.ok) throw new Error('Erro no download');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pedidos_email_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Excel baixado com sucesso!');
    } catch {
      toast.error('Erro ao baixar Excel');
    } finally {
      setDownloading(false);
    }
  };

  const formatDate = (d: string | null) => {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('pt-BR');
    } catch {
      return d;
    }
  };

  const displayFornecedores = selectedForn ? [selectedForn] : fornecedores;
  const displayOrders = selectedForn
    ? (byFornecedor[selectedForn] || [])
    : allOrders;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-60 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="shadow-sm border-0 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#667eea15' }}>
                <Mail className="w-5 h-5" style={{ color: '#667eea' }} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium">Total da Semana</p>
                <p className="text-2xl font-bold text-gray-900">{totalPedidos}</p>
                <p className="text-[11px] text-gray-400">{periodoStr}</p>
              </div>
            </div>
          </CardContent>
          <div className="h-1" style={{ backgroundColor: '#667eea' }} />
        </Card>
        <Card className="shadow-sm border-0 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#4ec9b015' }}>
                <FileSpreadsheet className="w-5 h-5" style={{ color: '#4ec9b0' }} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium">EMB</p>
                <p className="text-2xl font-bold text-gray-900">{emb}</p>
                <p className="text-[11px] text-gray-400">embalagens</p>
              </div>
            </div>
          </CardContent>
          <div className="h-1" style={{ backgroundColor: '#4ec9b0' }} />
        </Card>
        <Card className="shadow-sm border-0 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#48bb7815' }}>
                <FileSpreadsheet className="w-5 h-5" style={{ color: '#48bb78' }} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium">MPG</p>
                <p className="text-2xl font-bold text-gray-900">{mpg}</p>
                <p className="text-[11px] text-gray-400">materia-prima</p>
              </div>
            </div>
          </CardContent>
          <div className="h-1" style={{ backgroundColor: '#48bb78' }} />
        </Card>
        <Card className="shadow-sm border-0 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: '#764ba215' }}>
                <Users className="w-5 h-5" style={{ color: '#764ba2' }} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium">Fornecedores</p>
                <p className="text-2xl font-bold text-gray-900">{fornecedores.length}</p>
                <p className="text-[11px] text-gray-400">com pedidos</p>
              </div>
            </div>
          </CardContent>
          <div className="h-1" style={{ backgroundColor: '#764ba2' }} />
        </Card>
      </div>

      {/* Email Text Section */}
      <Card className="shadow-sm border-0">
        <CardHeader className="pb-3 pt-5 px-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#667eea15' }}>
                <Send className="w-5 h-5" style={{ color: '#667eea' }} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold text-gray-900">Texto para Email</CardTitle>
                <CardDescription className="text-xs text-gray-500 mt-0.5">
                  Assunto e corpo pre-montados. Selecione os pedidos e copie.
                </CardDescription>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={handleDownloadExcel}
                disabled={downloading}
              >
                {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Baixar Excel
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          {/* Assunto */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-gray-500">Assunto do Email</label>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={handleCopySubject}
              >
                {copied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copiado!' : 'Copiar'}
              </Button>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <p className="text-sm font-semibold text-gray-800">{emailSubject}</p>
            </div>
          </div>

          {/* Corpo */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-gray-500">
                Corpo do Email ({selectedOrders.size} de {allOrders.length} pedidos selecionados)
              </label>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1 text-xs"
                onClick={handleCopyBody}
              >
                {emailCopied ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                {emailCopied ? 'Copiado!' : 'Copiar Tudo'}
              </Button>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 max-h-64 overflow-y-auto custom-scrollbar">
              <pre className="text-sm text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">{getSelectedText()}</pre>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Fornecedor Filter Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSelectedForn(null)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
            !selectedForn
              ? 'text-white shadow-sm'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
          style={!selectedForn ? { backgroundColor: '#667eea' } : {}}
        >
          Todos ({allOrders.length})
        </button>
        {fornecedores.map(f => {
          const count = (byFornecedor[f] || []).length;
          return (
            <button
              key={f}
              onClick={() => setSelectedForn(selectedForn === f ? null : f)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                selectedForn === f
                  ? 'text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
              style={selectedForn === f ? { backgroundColor: '#764ba2' } : {}}
            >
              {f} ({count})
            </button>
          );
        })}
      </div>

      {/* Orders Table with Checkboxes */}
      <Card className="shadow-sm border-0">
        <CardHeader className="pb-2 pt-4 px-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-gray-700">
              Pedidos da Proxima Semana
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-gray-500"
                onClick={toggleAllGlobal}
              >
                {selectedOrders.size === allOrders.length ? 'Desselecionar Todos' : 'Selecionar Todos'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
            {displayFornecedores.map(forn => {
              const fornOrders = (byFornecedor[forn] || []).filter(o =>
                !selectedForn || forn === selectedForn
              );
              const allFornSelected = fornOrders.every(o => selectedOrders.has(o.id));
              const someFornSelected = fornOrders.some(o => selectedOrders.has(o.id));
              return (
                <div key={forn}>
                  {/* Fornecedor Header */}
                  <div
                    className="flex items-center gap-3 px-4 py-2 bg-gray-50/80 border-b border-gray-100 sticky top-0 z-10"
                    onClick={() => toggleAll(forn)}
                  >
                    <Checkbox
                      checked={allFornSelected ? true : someFornSelected ? 'indeterminate' : false}
                      onCheckedChange={() => toggleAll(forn)}
                      onClick={(e) => e.stopPropagation()}
                    />                    <span className="text-xs font-semibold text-gray-700">{forn}</span>
                    <Badge className="bg-violet-100 text-violet-700 border-violet-200 hover:bg-violet-100 text-[10px]">
                      {fornOrders.length} pedidos
                    </Badge>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-gray-50/50 hover:bg-gray-50/50">
                        <TableHead className="w-10" />
                        <TableHead className="text-xs font-semibold text-gray-500 h-9">Pedido</TableHead>
                        <TableHead className="text-xs font-semibold text-gray-500 h-9">Item</TableHead>
                        <TableHead className="text-xs font-semibold text-gray-500 h-9 hidden md:table-cell">Descricao</TableHead>
                        <TableHead className="text-xs font-semibold text-gray-500 h-9">Entrega</TableHead>
                        <TableHead className="text-xs font-semibold text-gray-500 h-9">Qtd</TableHead>
                        <TableHead className="text-xs font-semibold text-gray-500 h-9">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fornOrders.map(order => (
                        <TableRow
                          key={order.id}
                          className={`hover:bg-gray-50/50 ${selectedOrders.has(order.id) ? 'bg-violet-50/50' : ''}`}
                        >
                          <TableCell>
                            <Checkbox
                              checked={selectedOrders.has(order.id)}
                              onCheckedChange={() => toggleOrder(order.id)}
                            />
                          </TableCell>
                          <TableCell className="text-sm font-medium text-gray-900">{order.pedido}</TableCell>
                          <TableCell>
                            <span className={`text-sm font-semibold ${order.item === 'EMB' ? 'text-violet-600' : 'text-emerald-600'}`}>
                              {order.item}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm text-gray-500 max-w-[200px] truncate hidden md:table-cell">{order.descricao}</TableCell>
                          <TableCell className="text-sm text-gray-600">{formatDate(order.dataEntrega)}</TableCell>
                          <TableCell className="text-sm text-gray-600">
                            {order.quantidade ? `${order.quantidade} ${order.unidade || ''}` : '—'}
                          </TableCell>
                          <TableCell>
                            {order.status === 'Entregue' ? (
                              <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-100">Entregue</Badge>
                            ) : (
                              <Badge className="bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100">Pendente</Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              );
            })}
          </div>
          <div className="px-4 py-2.5 border-t border-gray-100 flex items-center justify-between">
            <p className="text-xs text-gray-400">
              {selectedOrders.size} de {allOrders.length} pedidos selecionados
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 text-xs"
              onClick={handleCopyBody}
            >
              <Copy className="w-3 h-3" />
              Copiar Texto
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
