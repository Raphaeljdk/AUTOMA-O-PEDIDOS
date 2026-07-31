# scripts/automacao.py
import os
import json
import pandas as pd
import logging
from datetime import datetime, timedelta
from scripts.utils import load_config, get_semana_seguinte, registrar_log

logger = logging.getLogger(__name__)


def buscar_arquivo_pedidos():
    """Busca o arquivo de pedidos mais recente no diretório base."""
    config = load_config()
    caminho_base = config['CAMINHO_BASE']
    nome_arquivo = config['NOME_ARQUIVO']
    extensoes = config['EXTENSOES']

    if not os.path.exists(caminho_base):
        registrar_log(f"Diretório base não encontrado: {caminho_base}", "ERROR")
        return None

    arquivos_encontrados = []
    for f in os.listdir(caminho_base):
        if any(f.lower().endswith(ext) for ext in extensoes):
            if nome_arquivo.upper() in f.upper():
                arquivos_encontrados.append(os.path.join(caminho_base, f))

    if not arquivos_encontrados:
        # Tentar qualquer arquivo Excel
        for f in os.listdir(caminho_base):
            if any(f.lower().endswith(ext) for ext in extensoes):
                arquivos_encontrados.append(os.path.join(caminho_base, f))

    if not arquivos_encontrados:
        registrar_log("Nenhum arquivo de pedidos encontrado.", "WARNING")
        return None

    # Mais recente
    arquivos_encontrados.sort(key=lambda x: os.path.getmtime(x), reverse=True)
    return arquivos_encontrados[0]


def filtrar_pedidos(df, itens_filtro=None, data_inicio=None, data_fim=None):
    """Filtra o DataFrame pelos itens e período especificados."""
    if df is None or df.empty:
        return pd.DataFrame()

    df_filtrado = df.copy()

    # Identificar colunas de Item e Data
    col_item = None
    for c in ['Item', 'item', 'ITEM', 'Tipo', 'TIPO']:
        if c in df_filtrado.columns:
            col_item = c
            break

    col_data = None
    for c in ['Dt Entrega', 'dt_entrega', 'DT ENTREGA', 'Data Entrega', 'Data']:
        if c in df_filtrado.columns:
            col_data = c
            break

    # Filtrar por item
    if col_item and itens_filtro:
        mask = df_filtrado[col_item].astype(str).str.upper().isin([i.upper() for i in itens_filtro])
        df_filtrado = df_filtrado[mask]

    # Filtrar por data
    if col_data and data_inicio and data_fim:
        df_filtrado[col_data] = pd.to_datetime(df_filtrado[col_data], errors='coerce')
        df_filtrado = df_filtrado[
            (df_filtrado[col_data] >= data_inicio) &
            (df_filtrado[col_data] <= data_fim)
        ]

    return df_filtrado


def processar_pedidos(data_inicio=None, data_fim=None):
    """Processa os pedidos: busca, filtra e salva resultado.

    Returns:
        dict com chaves: success, total, ignorados, mensagem, arquivo_gerado
    """
    config = load_config()

    try:
        registrar_log("Iniciando processamento de pedidos...")

        # Buscar arquivo
        arquivo = buscar_arquivo_pedidos()
        if not arquivo:
            return {
                'success': False,
                'total': 0,
                'ignorados': 0,
                'mensagem': 'Nenhum arquivo de pedidos encontrado.',
                'arquivo_gerado': None
            }

        registrar_log(f"Arquivo encontrado: {os.path.basename(arquivo)}")

        # Ler Excel
        df = pd.read_excel(arquivo, engine='openpyxl')
        total_original = len(df)
        registrar_log(f"Total de registros no arquivo: {total_original}")

        # Calcular período se não informado
        if not data_inicio or not data_fim:
            data_inicio, data_fim = get_semana_seguinte()

        # Filtrar
        itens_filtro = config.get('ITENS_FILTRO', ['EMB', 'MPG'])
        df_filtrado = filtrar_pedidos(df, itens_filtro, data_inicio, data_fim)
        total_filtrado = len(df_filtrado)
        ignorados = total_original - total_filtrado

        if df_filtrado.empty:
            registrar_log(f"Nenhum pedido encontrado para o período.", "WARNING")
            return {
                'success': False,
                'total': 0,
                'ignorados': ignorados,
                'mensagem': f'Nenhum pedido encontrado para {data_inicio.strftime("%d/%m/%Y")} a {data_fim.strftime("%d/%m/%Y")}.',
                'arquivo_gerado': None
            }

        # Salvar arquivo filtrado
        pasta_saida = os.path.join(config['CAMINHO_BASE'], config['PASTA_SAIDA'])
        os.makedirs(pasta_saida, exist_ok=True)

        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        nome_saida = f"pedidos_filtrados_{timestamp}.xlsx"
        caminho_saida = os.path.join(pasta_saida, nome_saida)

        df_filtrado.to_excel(caminho_saida, index=False, engine='openpyxl')
        registrar_log(f"Arquivo filtrado salvo: {caminho_saida}")

        # Salvar no histórico do banco
        _salvar_historico(total_filtrado, ignorados, nome_saida)

        mensagem = (f"Processamento concluído com sucesso! "
                    f"{total_filtrado} pedidos encontrados. {ignorados} ignorados.")
        registrar_log(mensagem)

        return {
            'success': True,
            'total': total_filtrado,
            'ignorados': ignorados,
            'mensagem': mensagem,
            'arquivo_gerado': caminho_saida
        }

    except Exception as e:
        erro_msg = f"Erro ao processar pedidos: {str(e)}"
        registrar_log(erro_msg, "ERROR")
        return {
            'success': False,
            'total': 0,
            'ignorados': 0,
            'mensagem': erro_msg,
            'arquivo_gerado': None
        }


def _salvar_historico(total, ignorados, arquivo):
    """Salva registro no histórico de execuções."""
    try:
        import sqlite3
        db_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'database', 'pedidos.db')
        os.makedirs(os.path.dirname(db_path), exist_ok=True)

        conn = sqlite3.connect(db_path)
        c = conn.cursor()
        c.execute('''
            CREATE TABLE IF NOT EXISTS historico_execucoes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                data_execucao TEXT,
                total_pedidos INTEGER,
                ignorados INTEGER,
                arquivo_gerado TEXT,
                status TEXT
            )
        ''')
        c.execute('''
            INSERT INTO historico_execucoes (data_execucao, total_pedidos, ignorados, arquivo_gerado, status)
            VALUES (?, ?, ?, ?, ?)
        ''', (
            datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
            total, ignorados, arquivo, 'sucesso'
        ))
        conn.commit()
        conn.close()
    except Exception as e:
        logger.error(f"Erro ao salvar histórico: {e}")


def get_historico():
    """Retorna o histórico de execuções."""
    try:
        import sqlite3
        db_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'database', 'pedidos.db')
        if not os.path.exists(db_path):
            return []

        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        c = conn.cursor()
        c.execute('SELECT * FROM historico_execucoes ORDER BY id DESC LIMIT 50')
        rows = [dict(r) for r in c.fetchall()]
        conn.close()
        return rows
    except Exception as e:
        logger.error(f"Erro ao buscar histórico: {e}")
        return []
