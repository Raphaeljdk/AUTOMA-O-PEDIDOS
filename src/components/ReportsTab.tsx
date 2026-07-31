'use client';

import { useState, useEffect, useCallback } from 'react';
import { FileText, Download, Settings, Loader2, FileSpreadsheet, Table as TableIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface Report {
  id: string;
  arquivo: string;
  data: string;
  totalPedidos: number;
}

export default function ReportsTab() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [periodo, setPeriodo] = useState('90d');
  const [tipo, setTipo] = useState('all');

  const fetchReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reports');
      const data = await res.json();
      setReports(data.reports || []);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleGenerateReport = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodo, tipo }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Relatorio gerado: ${data.fileName}`);
        fetchReports();
      } else {
        toast.error('Erro ao gerar relatorio');
      }
    } catch {
      toast.error('Erro ao gerar relatorio');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (reportTipo: string) => {
    setDownloading(true);
    try {
      const params = new URLSearchParams({
        periodo,
        item: tipo,
        tipo: reportTipo || 'completo',
      });
      const res = await fetch(`/api/download?${params}`);
      if (!res.ok) throw new Error('Erro no download');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Download concluido!');
    } catch {
      toast.error('Erro ao baixar relatorio');
    } finally {
      setDownloading(false);
    }
  };

  const formatDate = (d: string) => {
    try {
      return new Date(d).toLocaleString('pt-BR');
    } catch {
      return d;
    }
  };

  return (
    <div className="space-y-6">
      {/* Download Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Relatorio Completo */}
        <Card className="shadow-sm border-0 hover:shadow-md transition-shadow">
          <CardHeader className="pb-3 pt-5 px-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#667eea15' }}>
                <FileText className="w-5 h-5" style={{ color: '#667eea' }} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold text-gray-900">Relatorio Completo</CardTitle>
                <CardDescription className="text-xs text-gray-500 mt-0.5">
                  Excel com todos os pedidos do periodo
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-5 pb-5 flex flex-col gap-2">
            <Button
              onClick={() => handleDownload('completo')}
              disabled={downloading}
              className="gap-2 text-white font-semibold shadow-sm hover:shadow-md transition-all w-full"
              style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Baixar Excel
            </Button>
          </CardContent>
        </Card>

        {/* Pedidos da Semana */}
        <Card className="shadow-sm border-0 hover:shadow-md transition-shadow">
          <CardHeader className="pb-3 pt-5 px-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#48bb7815' }}>
                <TableIcon className="w-5 h-5" style={{ color: '#48bb78' }} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold text-gray-900">Pedidos da Semana</CardTitle>
                <CardDescription className="text-xs text-gray-500 mt-0.5">
                  Pedidos da proxima segunda a sexta
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-5 pb-5 flex flex-col gap-2">
            <Button
              onClick={() => handleDownload('semanal')}
              disabled={downloading}
              className="gap-2 text-white font-semibold shadow-sm hover:shadow-md transition-all w-full"
              style={{ backgroundColor: '#48bb78' }}
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Baixar Semanal
            </Button>
          </CardContent>
        </Card>

        {/* Opcoes */}
        <Card className="shadow-sm border-0">
          <CardHeader className="pb-3 pt-5 px-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#4ec9b015' }}>
                <Settings className="w-5 h-5" style={{ color: '#4ec9b0' }} />
              </div>
              <div>
                <CardTitle className="text-base font-semibold text-gray-900">Opcoes</CardTitle>
                <CardDescription className="text-xs text-gray-500 mt-0.5">
                  Periodo e tipo para os relatorios
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-5 pb-5 space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-medium text-gray-500">Periodo</label>
              <Select value={periodo} onValueChange={setPeriodo}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">Ultima Semana</SelectItem>
                  <SelectItem value="30d">Ultimo Mes</SelectItem>
                  <SelectItem value="90d">Ultimo Trimestre</SelectItem>
                  <SelectItem value="365d">Ultimo Ano</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-gray-500">Tipo</label>
              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="EMB">EMB</SelectItem>
                  <SelectItem value="MPG">MPG</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Reports Table */}
      <Card className="shadow-sm border-0">
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm font-semibold text-gray-700">
            Historico de Geracoes
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="max-h-80 overflow-y-auto custom-scrollbar">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50/80 hover:bg-gray-50/80">
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Arquivo</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Data</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Pedidos</TableHead>
                  <TableHead className="text-xs font-semibold text-gray-500 h-9">Baixar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-12" /></TableCell>
                      <TableCell><Skeleton className="h-8 w-20" /></TableCell>
                    </TableRow>
                  ))
                ) : reports.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-gray-400 text-sm">
                      Nenhum relatorio gerado
                    </TableCell>
                  </TableRow>
                ) : (
                  reports.map((report) => (
                    <TableRow key={report.id} className="hover:bg-gray-50/50">
                      <TableCell className="text-sm font-medium text-gray-900">
                        <div className="flex items-center gap-2">
                          <FileSpreadsheet className="w-4 h-4 text-green-600" />
                          {report.arquivo}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">{formatDate(report.data)}</TableCell>
                      <TableCell>
                        <Badge className="bg-violet-100 text-violet-700 border-violet-200 hover:bg-violet-100">
                          {report.totalPedidos} pedidos
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 gap-1.5 text-xs"
                          onClick={() => handleDownload('completo')}
                          disabled={downloading}
                        >
                          {downloading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                          Baixar
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
