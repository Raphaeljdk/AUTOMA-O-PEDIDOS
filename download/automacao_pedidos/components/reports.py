# components/reports.py
import os
import base64
import logging
from datetime import datetime
from jinja2 import Template

logger = logging.getLogger(__name__)

BASE_DIR = os.path.dirname(os.path.dirname(__file__))


class ReportGenerator:
    def __init__(self):
        self.output_dir = os.path.join(BASE_DIR, 'relatorios')
        self.template_dir = os.path.join(BASE_DIR, 'templates')
        os.makedirs(self.output_dir, exist_ok=True)

    def generate_pdf(self, df, titulo="Relatório de Pedidos de Compras"):
        """Gera relatório PDF usando pdfkit."""
        try:
            data = self._prepare_data(df)

            template_path = os.path.join(self.template_dir, 'report_template.html')
            with open(template_path, 'r', encoding='utf-8') as f:
                template = Template(f.read())

            html_content = template.render(
                titulo=titulo,
                empresa="Polyexcel Comércio de Plásticos Ltda",
                data_geracao=datetime.now().strftime('%d/%m/%Y %H:%M'),
                **data
            )

            pdf_filename = f"relatorio_pedidos_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
            pdf_path = os.path.join(self.output_dir, pdf_filename)

            options = {
                'page-size': 'A4',
                'margin-top': '20mm', 'margin-right': '15mm',
                'margin-bottom': '20mm', 'margin-left': '15mm',
                'encoding': 'UTF-8',
                'no-outline': None,
                'enable-local-file-access': None
            }

            import pdfkit
            pdfkit.from_string(html_content, pdf_path, options=options)
            logger.info(f"PDF gerado: {pdf_path}")
            return pdf_path

        except Exception as e:
            logger.error(f"Erro ao gerar PDF: {e}")
            return None

    def _prepare_data(self, df):
        if df.empty:
            return {
                'total_pedidos': 0, 'total_emb': 0, 'total_mpg': 0,
                'total_fornecedores': 0, 'graficos': [], 'pedidos': []
            }

        total = len(df)
        emb = len(df[df['Item'].str.upper() == 'EMB']) if 'Item' in df.columns else 0
        mpg = len(df[df['Item'].str.upper() == 'MPG']) if 'Item' in df.columns else 0
        forn = df['Fornecedor'].nunique() if 'Fornecedor' in df.columns else 0

        # Gerar gráficos como imagens
        graficos = self._chart_images(df)

        # Pedidos como dict
        pedidos = []
        cols = ['N do Pedido', 'Fornecedor', 'Item', 'Dscription', 'Dt Entrega']
        for _, row in df.head(50).iterrows():
            p = {}
            for c in cols:
                if c in df.columns:
                    val = row[c]
                    if hasattr(val, 'strftime'):
                        val = val.strftime('%d/%m/%Y')
                    p[c] = str(val) if val is not None else '-'
            pedidos.append(p)

        return {
            'total_pedidos': total, 'total_emb': emb, 'total_mpg': mpg,
            'total_fornecedores': forn, 'graficos': graficos, 'pedidos': pedidos
        }

    def _chart_images(self, df):
        graficos = []
        try:
            from components.dashboard import (
                _make_evolucao_fig, _make_distribuicao_fig, _make_fornecedores_fig
            )
            import plotly.io as pio

            for nome, fn in [
                ('Evolução Semanal', _make_evolucao_fig),
                ('Distribuição EMB/MPG', _make_distribuicao_fig),
                ('Top Fornecedores', _make_fornecedores_fig),
            ]:
                fig = fn(df)
                img_bytes = pio.to_image(fig, format='png', scale=2)
                b64 = base64.b64encode(img_bytes).decode('utf-8')
                graficos.append({'nome': nome, 'imagem': b64})
        except Exception as e:
            logger.error(f"Erro ao gerar imagens: {e}")
        return graficos


report_generator = ReportGenerator()
